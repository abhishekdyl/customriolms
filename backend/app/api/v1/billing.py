import logging
import uuid
from datetime import datetime, timezone

import razorpay
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from razorpay.errors import SignatureVerificationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_allow_trial_suspended, require_role
from app.core.database import get_db
from app.models.coupon import Coupon, CouponRedemption
from app.models.org import Org, OrgPlan, OrgStatus
from app.models.org_payment import OrgPayment, OrgPaymentStatus
from app.models.platform_settings import SINGLETON_ID, PlatformSettings
from app.models.user import RoleName, User
from app.schemas.billing import (
    CheckoutOut, CheckoutRequest, CouponCreate, CouponOut, CouponRedemptionOut, CouponUpdate,
    CouponValidateOut, CouponValidateRequest, OrgPaymentOut,
    PlanPrice, PricingOut, VerifyPaymentOut, VerifyPaymentRequest,
)
from app.services import coupon_service, plan_limits_service
from app.services.invoice_service import compose_address, render_invoice_pdf
from app.services.notification_service import send_email_with_attachment_if_configured

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/billing", tags=["billing"])

_PRICE_FIELD = {
    "starter": "price_starter_monthly",
    "growth": "price_growth_monthly",
    "enterprise": "price_enterprise_monthly",
}


async def _get_settings(db: AsyncSession) -> PlatformSettings:
    row = (await db.execute(select(PlatformSettings).where(PlatformSettings.id == SINGLETON_ID))).scalar_one_or_none()
    if row is None:
        row = PlatformSettings(id=SINGLETON_ID)
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


def _razorpay_client(settings_row: PlatformSettings) -> razorpay.Client:
    if not settings_row.razorpay_key_id or not settings_row.razorpay_key_secret:
        raise HTTPException(status_code=503, detail="Online payment isn't configured yet. Contact your Riosmart representative.")
    return razorpay.Client(auth=(settings_row.razorpay_key_id, settings_row.razorpay_key_secret))


async def _require_org_admin(user: User = Depends(get_current_user_allow_trial_suspended)) -> User:
    """Billing's own gate, deliberately NOT require_capability (that
    depends on plain get_current_user, which 403s a trial_expired org
    outright — exactly the user who needs to reach these endpoints). Only
    an Org Admin manages their org's billing; Team Lead/Learner never do,
    trial-expired or not."""
    if user.role != RoleName.ORG_ADMIN:
        raise HTTPException(status_code=403, detail="Only an Org Admin can manage billing for this organization.")
    return user


def _compute_breakdown(base_amount: int, settings_row: PlatformSettings) -> tuple[int, int, int]:
    """base_amount is a plan's own price (paise). Returns (gst_amount,
    gateway_fee_amount, total) — each ADDED ON TOP of base_amount, each
    independently 0 whenever its own *_enabled toggle is off. This is the
    one place that formula lives; both get_pricing (informational,
    "what would it cost right now") and create_checkout (what actually
    gets charged and locked into the OrgPayment row) call this, so they
    can never drift apart."""
    gst_amount = round(base_amount * settings_row.gst_rate_percent / 100) if settings_row.gst_enabled else 0
    gateway_fee_amount = round(base_amount * settings_row.gateway_fee_percent / 100) if settings_row.gateway_fee_enabled else 0
    return gst_amount, gateway_fee_amount, base_amount + gst_amount + gateway_fee_amount


@router.get("/pricing", response_model=PricingOut)
async def get_pricing(db: AsyncSession = Depends(get_db)):
    """Public, unauthenticated — same reasoning as orgs.py's
    platform-status: the trial-ended upgrade screen needs this before a
    suspended org's token is good for much else, and a visitor on the
    registration page can use it to advertise the trial length. Only
    plans with a non-zero configured price are listed (see
    PlatformSettings.price_*_monthly's docstring). The gst/gateway-fee
    breakdown here is purely informational (today's rates applied to
    today's price) — see _compute_breakdown's docstring."""
    settings_row = await _get_settings(db)
    plans = []
    for plan, field in _PRICE_FIELD.items():
        base = getattr(settings_row, field)
        if base <= 0:
            continue
        gst_amount, gateway_fee_amount, total = _compute_breakdown(base, settings_row)
        plan_enum = OrgPlan(plan)
        plans.append(PlanPrice(
            plan=plan, monthly_price=base, gst_amount=gst_amount, gateway_fee_amount=gateway_fee_amount,
            total_amount=total,
            user_limit=plan_limits_service.get_user_limit(settings_row, plan_enum),
            course_limit=plan_limits_service.get_course_limit(settings_row, plan_enum),
        ))
    return PricingOut(trial_days=settings_row.trial_days, razorpay_key_id=settings_row.razorpay_key_id, plans=plans)


@router.post("/coupons", response_model=CouponOut, status_code=201, dependencies=[Depends(require_role(RoleName.SUPER_ADMIN))])
async def create_coupon(body: CouponCreate, db: AsyncSession = Depends(get_db)):
    """Super Admin only — creates one of the platform-wide
    org-subscription coupons (see Coupon's own docstring). code is
    normalized upper-case, same as coupon_service's lookup, so "save20"
    and "SAVE20" are always the same coupon and a duplicate is caught
    by the column's own unique constraint."""
    coupon = Coupon(
        code=body.code.strip().upper(), discount_type=body.discount_type, discount_value=body.discount_value,
        applicable_plans=body.applicable_plans, applicable_org_ids=body.applicable_org_ids,
        starts_at=body.starts_at, ends_at=body.ends_at,
        max_redemptions=body.max_redemptions, per_org_limit=body.per_org_limit, active=body.active,
    )
    db.add(coupon)
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise HTTPException(status_code=400, detail="A coupon with that code already exists.")
    await db.refresh(coupon)
    return CouponOut.model_validate(coupon, from_attributes=True)


@router.get("/coupons", response_model=list[CouponOut], dependencies=[Depends(require_role(RoleName.SUPER_ADMIN))])
async def list_coupons(db: AsyncSession = Depends(get_db)):
    """Super Admin only — every org-subscription coupon, newest first,
    each with its own redemption_count for the usage-reporting view."""
    rows = (
        await db.execute(
            select(Coupon, func.count(CouponRedemption.id))
            .outerjoin(CouponRedemption, CouponRedemption.coupon_id == Coupon.id)
            .group_by(Coupon.id)
            .order_by(Coupon.created_at.desc())
        )
    ).all()
    return [
        CouponOut.model_validate(coupon, from_attributes=True).model_copy(update={"redemption_count": count})
        for coupon, count in rows
    ]


@router.get("/coupons/{coupon_id}/redemptions", response_model=list[CouponRedemptionOut], dependencies=[Depends(require_role(RoleName.SUPER_ADMIN))])
async def list_coupon_redemptions(coupon_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Super Admin only — which org used this coupon, how many times,
    and how much it saved them (the confirmed reporting requirement)."""
    rows = (
        await db.execute(
            select(CouponRedemption, Org.name)
            .join(Org, Org.id == CouponRedemption.org_id)
            .where(CouponRedemption.coupon_id == coupon_id)
            .order_by(CouponRedemption.redeemed_at.desc())
        )
    ).all()
    return [
        CouponRedemptionOut(
            id=r.id, org_id=r.org_id, org_name=org_name, payment_id=r.payment_id,
            discount_amount=r.discount_amount, redeemed_at=r.redeemed_at,
        )
        for r, org_name in rows
    ]


@router.patch("/coupons/{coupon_id}", response_model=CouponOut, dependencies=[Depends(require_role(RoleName.SUPER_ADMIN))])
async def update_coupon(coupon_id: uuid.UUID, body: CouponUpdate, db: AsyncSession = Depends(get_db)):
    """Super Admin only — partial update (e.g. deactivate, extend
    ends_at, raise max_redemptions). code itself is never editable —
    see CouponUpdate's own docstring."""
    coupon = (await db.execute(select(Coupon).where(Coupon.id == coupon_id))).scalar_one_or_none()
    if coupon is None:
        raise HTTPException(status_code=404, detail="Coupon not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(coupon, field, value)
    await db.commit()
    await db.refresh(coupon)
    return CouponOut.model_validate(coupon, from_attributes=True)


@router.delete("/coupons/{coupon_id}", status_code=204, dependencies=[Depends(require_role(RoleName.SUPER_ADMIN))])
async def delete_coupon(coupon_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Super Admin only — removes a coupon outright. Only allowed while
    it has never actually been redeemed (CouponRedemption rows reference
    it by a non-nullable FK with no cascade, and a redeemed coupon is
    audit history — see that model's own docstring on why those rows are
    never edited after insert either). A coupon that's been used should
    be deactivated (PATCH active=false) instead of deleted, same as the
    "deactivate and create a new one instead of editing the code" guidance
    on CouponUpdate."""
    coupon = (await db.execute(select(Coupon).where(Coupon.id == coupon_id))).scalar_one_or_none()
    if coupon is None:
        raise HTTPException(status_code=404, detail="Coupon not found")
    redemption_count = (await db.execute(
        select(func.count()).select_from(CouponRedemption).where(CouponRedemption.coupon_id == coupon_id)
    )).scalar_one()
    if redemption_count > 0:
        raise HTTPException(status_code=400, detail="This coupon has already been redeemed — deactivate it instead of deleting it.")
    await db.delete(coupon)
    await db.commit()


@router.post("/coupons/validate", response_model=CouponValidateOut)
async def validate_coupon(
    body: CouponValidateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(_require_org_admin),
):
    """Live feedback for the upgrade screen's "Apply coupon" field,
    before the Org Admin commits to checkout — never mints an order or
    touches any row. See CouponValidateRequest's docstring: the exact
    same coupon_service checks run again inside create_checkout."""
    settings_row = await _get_settings(db)
    base = getattr(settings_row, _PRICE_FIELD[body.plan.value])
    try:
        _coupon, discount_amount = await coupon_service.validate_org_coupon(
            db, body.coupon_code, current_user.org_id, body.plan.value, base,
        )
    except coupon_service.CouponError as exc:
        return CouponValidateOut(valid=False, message=str(exc))
    return CouponValidateOut(valid=True, discount_amount=discount_amount)


@router.post("/checkout", response_model=CheckoutOut)
async def create_checkout(
    body: CheckoutRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(_require_org_admin),
):
    """Mints a Razorpay order for the calling Org Admin's own org and a
    matching OrgPayment row (status=created) — the frontend hands the
    order straight to Razorpay's Checkout widget. Nothing about the org
    changes yet; that only happens once /billing/verify or the webhook
    confirms a real payment (see those docstrings).

    The order (and the row) charge (base - discount) + gst + gateway
    fee, computed from whatever PlatformSettings says RIGHT NOW — once
    this order exists, that breakdown is locked into the row and never
    recalculated, even if a Super Admin changes a rate/toggle, or the
    coupon itself changes, a second later.

    If body.coupon_code is set, it's validated and its discount is
    applied to base BEFORE _compute_breakdown runs — so GST/gateway fee
    are charged on the discounted amount, not the plan's raw list price
    (matches the confirmed invoice layout: "Subtotal" is already net of
    the coupon, and tax is computed on that). The coupon's own
    redemption row isn't written here — only once this payment actually
    confirms PAID (see _activate_from_payment) — so an abandoned
    checkout never consumes the coupon's quota."""
    settings_row = await _get_settings(db)
    base = getattr(settings_row, _PRICE_FIELD[body.plan.value])
    if base <= 0:
        raise HTTPException(status_code=400, detail=f"The {body.plan.value} plan isn't available for self-checkout.")

    coupon_id = None
    discount_amount = 0
    if body.coupon_code:
        try:
            coupon, discount_amount = await coupon_service.validate_org_coupon(
                db, body.coupon_code, current_user.org_id, body.plan.value, base,
            )
        except coupon_service.CouponError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        coupon_id = coupon.id

    discounted_base = base - discount_amount
    gst_amount, gateway_fee_amount, total = _compute_breakdown(discounted_base, settings_row)

    if total <= 0:
        # A 100%-off coupon (or any other way the total lands at exactly
        # 0) can never go through Razorpay — order.create() rejects a
        # zero-amount order outright, which is exactly what surfaced as
        # "Couldn't start checkout" here. Nothing to pay means nothing
        # to gate on a gateway: write the payment row already PAID (no
        # razorpay_order_id — there never was an order to have one) and
        # activate the org right here, through the exact same
        # _activate_from_payment every real payment goes through, so the
        # invoice/redemption bookkeeping is identical either way.
        payment = OrgPayment(
            org_id=current_user.org_id, plan=body.plan, amount=0, base_amount=base,
            gst_amount=gst_amount, gateway_fee_amount=gateway_fee_amount,
            coupon_id=coupon_id, discount_amount=discount_amount, currency="INR",
            razorpay_order_id=None, status=OrgPaymentStatus.CREATED,
        )
        db.add(payment)
        await db.flush()  # payment.id is needed below, before the commit _activate_from_payment does
        await _activate_from_payment(db, payment)
        return CheckoutOut(
            razorpay_order_id=None, razorpay_key_id=None, amount=0, base_amount=base,
            gst_amount=gst_amount, gateway_fee_amount=gateway_fee_amount,
            discount_amount=discount_amount, currency="INR", plan=body.plan, activated=True,
        )

    client = _razorpay_client(settings_row)
    try:
        order = client.order.create({"amount": total, "currency": "INR", "payment_capture": 1})
    except Exception:
        logger.exception("Razorpay order creation failed for org %s", current_user.org_id)
        raise HTTPException(status_code=502, detail="Couldn't reach the payment gateway. Try again in a moment.")

    payment = OrgPayment(
        org_id=current_user.org_id,
        plan=body.plan,
        amount=total,
        base_amount=base,
        gst_amount=gst_amount,
        gateway_fee_amount=gateway_fee_amount,
        coupon_id=coupon_id,
        discount_amount=discount_amount,
        currency="INR",
        razorpay_order_id=order["id"],
        status=OrgPaymentStatus.CREATED,
    )
    db.add(payment)
    await db.commit()

    return CheckoutOut(
        razorpay_order_id=order["id"], razorpay_key_id=settings_row.razorpay_key_id,
        amount=total, base_amount=base, gst_amount=gst_amount, gateway_fee_amount=gateway_fee_amount,
        discount_amount=discount_amount, currency="INR", plan=body.plan,
    )


async def _render_org_payment_invoice(db: AsyncSession, org: Org, settings_row: PlatformSettings, payment: OrgPayment) -> bytes:
    """Shared by the invoice-download endpoint and the auto-email right
    after payment. Uses the payment's OWN locked-in base_amount/
    gst_amount/gateway_fee_amount/discount_amount — never recomputed
    from today's PlatformSettings rates (or today's coupon), so this
    always matches what was actually charged, even years later after
    rates/toggles/coupons have changed. See PlatformSettings.
    company_state's docstring for the CGST+SGST vs IGST call (same_state
    only affects how a non-zero gst_amount is split for display, never
    whether there IS one)."""
    _coupon_code = None
    if payment.coupon_id:
        _coupon_code = (await db.execute(select(Coupon.code).where(Coupon.id == payment.coupon_id))).scalar_one_or_none()
    same_state = bool(
        org.billing_state and settings_row.company_state
        and org.billing_state.strip().lower() == settings_row.company_state.strip().lower()
    )
    return render_invoice_pdf(
        invoice_no=str(payment.id)[:8].upper(),
        issued_at=payment.paid_at or payment.created_at,
        status=payment.status.value,
        seller_name=settings_row.company_legal_name or "Riosmart",
        seller_detail=compose_address(
            settings_row.company_address, settings_row.company_city, settings_row.company_pincode,
        ) or "Riosmart LMS — subscription billing",
        buyer_name=org.name,
        buyer_detail=compose_address(org.billing_address, org.city, org.pincode, org.country) or org.contact_email,
        description=f"{payment.plan.value.title()} plan — monthly subscription",
        base_amount=payment.base_amount, gst_amount=payment.gst_amount, gateway_fee_amount=payment.gateway_fee_amount,
        discount_amount=payment.discount_amount, coupon_code=_coupon_code,
        total_amount=payment.amount, currency=payment.currency,
        razorpay_payment_id=payment.razorpay_payment_id,
        seller_gstin=settings_row.company_gstin, buyer_gstin=org.gstin,
        hsn_sac_code=settings_row.hsn_sac_code,
        same_state=same_state,
    )


async def _activate_from_payment(db: AsyncSession, payment: OrgPayment) -> None:
    """Shared by /verify and the webhook — whichever hears about a
    successful payment first does this; the other finds status already
    PAID and no-ops (see both callers).

    Leaves trial_ends_at untouched on purpose — same reasoning as
    orgs.py's activate_license: it's how the Pilots tab finds this org at
    all, and a past trial_ends_at on an ACTIVE org is harmless since the
    lazy expiry-check only ever fires while status is still TRIAL.

    Writes the CouponRedemption row right here, in the same commit as
    the PAID flip, if a coupon was locked into this payment at checkout
    — this (not checkout/order-creation time) is "the money is real"
    moment coupon_service's docstring describes, so an abandoned
    checkout never counts against the coupon's own usage limit."""
    org = (await db.execute(select(Org).where(Org.id == payment.org_id))).scalar_one()
    settings_row = await _get_settings(db)
    org.status = OrgStatus.ACTIVE
    org.plan = payment.plan
    # Both limits must move together — leaving course_limit at its old
    # (often trial) value here is exactly the bug this fix closes: an org
    # paying for Growth's 50 courses would otherwise stay capped at
    # whatever its previous plan (e.g. the 1-course trial) allowed.
    org.user_limit = plan_limits_service.get_user_limit(settings_row, payment.plan)
    org.course_limit = plan_limits_service.get_course_limit(settings_row, payment.plan)
    org.suspension_reason = None
    payment.status = OrgPaymentStatus.PAID
    payment.paid_at = datetime.now(timezone.utc)
    if payment.coupon_id:
        db.add(coupon_service.record_org_coupon_redemption(payment.coupon_id, payment.org_id, payment.id, payment.discount_amount))
    await db.commit()

    # Best-effort — emails the invoice to whichever of the org's own
    # contact_email or its (first) Org Admin's own login email is
    # available. Never raises: a failed/skipped send shouldn't undo an
    # otherwise-successful activation (send_email_with_attachment_if_configured
    # itself never raises either — see its docstring).
    to_addr = org.contact_email
    if not to_addr:
        admin = (
            await db.execute(select(User).where(User.org_id == org.id, User.role == RoleName.ORG_ADMIN).order_by(User.id))
        ).scalars().first()
        to_addr = admin.email if admin else None
    if to_addr:
        settings_row = await _get_settings(db)
        pdf_bytes = await _render_org_payment_invoice(db, org, settings_row, payment)
        await send_email_with_attachment_if_configured(
            db, org.id, to_addr,
            subject=f"Your Riosmart invoice — {payment.plan.value.title()} plan",
            body=(
                f"Hi,\n\nThanks for your payment — your {payment.plan.value.title()} plan subscription is now active.\n\n"
                f"Your invoice is attached. You can also download it any time from Billing in your Riosmart dashboard.\n\n"
                f"— Riosmart"
            ),
            attachment_filename=f"invoice-{str(payment.id)[:8]}.pdf", attachment_bytes=pdf_bytes,
            kind="Invoice",
        )


@router.post("/verify", response_model=VerifyPaymentOut)
async def verify_payment(
    body: VerifyPaymentRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(_require_org_admin),
):
    """The fast path: Razorpay Checkout's success callback hands the
    frontend these three fields, which land here for signature
    verification before anything is trusted. This is what gives the
    paying admin an instant "you're active" response — the webhook below
    is the slower, authoritative backup for when this call never happens
    (tab closed mid-payment, a flaky connection) rather than the primary
    path."""
    payment = (
        await db.execute(select(OrgPayment).where(OrgPayment.razorpay_order_id == body.razorpay_order_id))
    ).scalar_one_or_none()
    if payment is None or payment.org_id != current_user.org_id:
        raise HTTPException(status_code=404, detail="No matching checkout found for this order.")
    if payment.status == OrgPaymentStatus.PAID:
        return VerifyPaymentOut(activated=True, plan=payment.plan)  # webhook (or an earlier call) already handled it

    settings_row = await _get_settings(db)
    client = _razorpay_client(settings_row)
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": body.razorpay_order_id,
            "razorpay_payment_id": body.razorpay_payment_id,
            "razorpay_signature": body.razorpay_signature,
        })
    except SignatureVerificationError:
        payment.status = OrgPaymentStatus.FAILED
        await db.commit()
        raise HTTPException(status_code=400, detail="Payment verification failed. If money was deducted, contact support.")

    payment.razorpay_payment_id = body.razorpay_payment_id
    payment.razorpay_signature = body.razorpay_signature
    await _activate_from_payment(db, payment)
    return VerifyPaymentOut(activated=True, plan=payment.plan)


@router.get("/payments", response_model=list[OrgPaymentOut])
async def list_my_org_payments(db: AsyncSession = Depends(get_db), current_user: User = Depends(_require_org_admin)):
    """The Org Admin's own Billing page — exact mirror of orgs.py's
    Super-Admin-only list_org_payments, scoped to the caller's own org
    instead of taking an org_id. Newest first; empty means this org has
    never gone through self-checkout (still on its original trial, or
    every activation was a manual Super Admin override)."""
    result = await db.execute(
        select(OrgPayment).where(OrgPayment.org_id == current_user.org_id).order_by(OrgPayment.created_at.desc())
    )
    return result.scalars().all()


@router.get("/payments/{payment_id}/invoice")
async def get_my_org_payment_invoice(
    payment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(_require_org_admin),
):
    """Downloadable PDF for one of this org's own subscription payments —
    only ever the org's own rows, and only once Razorpay has actually
    confirmed the money (a CREATED/FAILED row has nothing to invoice)."""
    payment = (
        await db.execute(select(OrgPayment).where(OrgPayment.id == payment_id, OrgPayment.org_id == current_user.org_id))
    ).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if payment.status != OrgPaymentStatus.PAID:
        raise HTTPException(status_code=400, detail="This payment hasn't completed yet — there's nothing to invoice.")

    org = (await db.execute(select(Org).where(Org.id == current_user.org_id))).scalar_one()
    settings_row = await _get_settings(db)
    pdf_bytes = await _render_org_payment_invoice(db, org, settings_row, payment)
    return Response(
        content=pdf_bytes, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="invoice-{str(payment.id)[:8]}.pdf"'},
    )


@router.post("/webhook/razorpay", include_in_schema=False)
async def razorpay_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """The authoritative fallback /verify above's docstring mentions —
    configured as this org's webhook URL in the Razorpay dashboard, so it
    fires independently of whether the paying admin's browser ever called
    /verify. No user auth here (Razorpay calls this directly); trust comes
    entirely from the signature check against razorpay_webhook_secret, not
    from a session/token. Only acts on 'payment.captured'; every other
    event type is acknowledged and ignored. NOTE: this needs a public
    HTTPS URL to actually receive events — unreachable from a plain
    localhost dev setup, so it's only exercised for real once deployed."""
    settings_row = await _get_settings(db)
    if not settings_row.razorpay_webhook_secret:
        raise HTTPException(status_code=503, detail="Webhook isn't configured.")

    body_bytes = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    try:
        razorpay.Utility().verify_webhook_signature(body_bytes.decode(), signature, settings_row.razorpay_webhook_secret)
    except SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Invalid webhook signature.")

    payload = await request.json()
    event = payload.get("event")
    if event != "payment.captured":
        return {"ok": True}  # acknowledged, nothing to do

    order_id = payload["payload"]["payment"]["entity"]["order_id"]
    payment_id = payload["payload"]["payment"]["entity"]["id"]
    payment = (await db.execute(select(OrgPayment).where(OrgPayment.razorpay_order_id == order_id))).scalar_one_or_none()
    if payment is None:
        logger.warning("Razorpay webhook for unknown order_id %s", order_id)
        return {"ok": True}
    if payment.status != OrgPaymentStatus.PAID:
        payment.razorpay_payment_id = payment_id
        await _activate_from_payment(db, payment)
    return {"ok": True}
