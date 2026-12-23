"""Validation + redemption for both coupon systems:
  - Coupon/CouponRedemption — the Super Admin's own org-subscription
    discount codes, used from billing.py's /billing/checkout.
  - CourseCoupon/CourseCouponRedemption — an Org Admin's own
    course-enrolment discount codes, used from courses.py's
    /courses/{id}/enrol/checkout.

Kept as two separate functions per system rather than one generic one:
the restriction checks genuinely differ (plan/org-id scope vs
course/org-wide scope) and forcing them through one shared code path
would need more branching than it saves.

Redemption rows are only ever written once the matching payment flips
to PAID (billing.py's _activate_from_payment / course_service's
activate_course_payment) — never at checkout/order-creation time — so
an abandoned checkout never consumes a coupon's quota. See each
model's own docstring.
"""
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.coupon import Coupon, CouponRedemption, DiscountType
from app.models.course_coupon import CourseCoupon, CourseCouponRedemption, CourseCouponScope

_IST = timezone(timedelta(hours=5, minutes=30))


def _format_ist(dt: datetime) -> str:
    """Renders a UTC timestamp for an end-user-facing coupon message, in
    IST (this platform's own timezone throughout). "This coupon isn't
    active yet"/"has expired" used to say nothing about *when* — whoever
    hit it (an Org Admin who swears they just created the coupon with no
    start date, or a learner applying it at checkout) had no way to tell
    a genuinely future-dated/expired coupon apart from some other bug.
    Spelling out the exact moment turns that into a self-diagnosing
    message: if it names a date nobody set, that's the real bug to chase
    (check the coupon's Starts at/Ends at field via Edit); if it matches
    what's configured, the coupon is simply working as configured."""
    return dt.astimezone(_IST).strftime("%d %b %Y, %I:%M %p IST")


class CouponError(Exception):
    """Raised with a message that's safe to show directly to whoever typed
    the code in — callers turn this straight into HTTPException(400, str(e))."""


def _compute_discount(discount_type: DiscountType, discount_value: int, base_amount: int) -> int:
    """Returns the discount in paise, clamped to [0, base_amount] — a
    coupon can zero out a checkout entirely (confirmed design: price
    floor 0 is allowed) but never push it negative."""
    raw = round(base_amount * discount_value / 100) if discount_type == DiscountType.PERCENT else discount_value
    return max(0, min(raw, base_amount))


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def validate_org_coupon(
    db: AsyncSession, code: str, org_id: uuid.UUID, plan: str, base_amount: int,
) -> tuple[Coupon, int]:
    """Looks up a Super-Admin coupon for org-subscription checkout.
    Returns (coupon, discount_amount) if it's currently usable by this
    org for this plan right now, else raises CouponError. Called from
    billing.py's create_checkout (locks discount_amount into the
    OrgPayment row) and from the lightweight /billing/coupons/validate
    endpoint (live UI feedback before the Org Admin commits to
    checkout) — both must see exactly the same rules."""
    coupon = (await db.execute(select(Coupon).where(Coupon.code == code.strip().upper()))).scalar_one_or_none()
    if coupon is None or not coupon.active:
        raise CouponError("This coupon code isn't valid.")
    now = _now()
    if coupon.starts_at and now < coupon.starts_at:
        raise CouponError(f"This coupon isn't active yet — it starts {_format_ist(coupon.starts_at)}.")
    if coupon.ends_at and now > coupon.ends_at:
        raise CouponError(f"This coupon expired on {_format_ist(coupon.ends_at)}.")
    if coupon.applicable_plans and plan not in coupon.applicable_plans:
        raise CouponError("This coupon doesn't apply to the selected plan.")
    if coupon.applicable_org_ids and org_id not in coupon.applicable_org_ids:
        raise CouponError("This coupon isn't valid for your organization.")

    if coupon.max_redemptions is not None:
        total_used = (await db.execute(
            select(func.count()).select_from(CouponRedemption).where(CouponRedemption.coupon_id == coupon.id)
        )).scalar_one()
        if total_used >= coupon.max_redemptions:
            raise CouponError("This coupon has reached its usage limit.")
    if coupon.per_org_limit is not None:
        org_used = (await db.execute(
            select(func.count()).select_from(CouponRedemption).where(
                CouponRedemption.coupon_id == coupon.id, CouponRedemption.org_id == org_id,
            )
        )).scalar_one()
        if org_used >= coupon.per_org_limit:
            raise CouponError("Your organization has already used this coupon the maximum number of times.")

    return coupon, _compute_discount(coupon.discount_type, coupon.discount_value, base_amount)


def record_org_coupon_redemption(coupon_id: uuid.UUID, org_id: uuid.UUID, payment_id: uuid.UUID, discount_amount: int) -> CouponRedemption:
    """Builds the audit row — caller adds it to the session and commits
    alongside the rest of its own payment-activation changes (same
    transaction as the OrgPayment flip to PAID)."""
    return CouponRedemption(coupon_id=coupon_id, org_id=org_id, payment_id=payment_id, discount_amount=discount_amount)


async def validate_course_coupon(
    db: AsyncSession, code: str, course_id: uuid.UUID, user_id: uuid.UUID, base_amount: int,
) -> tuple[CourseCoupon, int]:
    """Looks up an Org Admin's own course-enrolment coupon. Tenant-scoped
    (course_coupons lives per-org) — caller must already be running with
    this org's own search_path set, same as every other tenant-table
    query, so 'code' is implicitly scoped to the calling org without
    needing an org_id check here. scope=COURSE must match course_id
    exactly; scope=ORG_WIDE (course_id is None on the row) applies to
    any of this org's own paid courses, so no course_id check there."""
    coupon = (await db.execute(select(CourseCoupon).where(CourseCoupon.code == code.strip().upper()))).scalar_one_or_none()
    if coupon is None or not coupon.active:
        raise CouponError("This coupon code isn't valid.")
    now = _now()
    if coupon.starts_at and now < coupon.starts_at:
        raise CouponError(f"This coupon isn't active yet — it starts {_format_ist(coupon.starts_at)}.")
    if coupon.ends_at and now > coupon.ends_at:
        raise CouponError(f"This coupon expired on {_format_ist(coupon.ends_at)}.")
    if coupon.scope == CourseCouponScope.COURSE and coupon.course_id != course_id:
        raise CouponError("This coupon doesn't apply to this course.")

    if coupon.max_redemptions is not None:
        total_used = (await db.execute(
            select(func.count()).select_from(CourseCouponRedemption).where(CourseCouponRedemption.coupon_id == coupon.id)
        )).scalar_one()
        if total_used >= coupon.max_redemptions:
            raise CouponError("This coupon has reached its usage limit.")
    if coupon.per_user_limit is not None:
        user_used = (await db.execute(
            select(func.count()).select_from(CourseCouponRedemption).where(
                CourseCouponRedemption.coupon_id == coupon.id, CourseCouponRedemption.user_id == user_id,
            )
        )).scalar_one()
        if user_used >= coupon.per_user_limit:
            raise CouponError("You've already used this coupon the maximum number of times.")

    return coupon, _compute_discount(coupon.discount_type, coupon.discount_value, base_amount)


def record_course_coupon_redemption(
    coupon_id: uuid.UUID, course_id: uuid.UUID, user_id: uuid.UUID, payment_id: uuid.UUID, discount_amount: int,
) -> CourseCouponRedemption:
    """Builds the audit row — caller adds it to the session and commits
    alongside the rest of its own payment-activation changes (same
    transaction as the CourseEnrolmentPayment flip to PAID)."""
    return CourseCouponRedemption(
        coupon_id=coupon_id, course_id=course_id, user_id=user_id, payment_id=payment_id, discount_amount=discount_amount,
    )
