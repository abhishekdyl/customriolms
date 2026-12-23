import uuid
from datetime import datetime

from pydantic import BaseModel

from app.models.coupon import DiscountType
from app.models.org import OrgPlan
from app.models.org_payment import OrgPaymentStatus


class OrgPaymentOut(BaseModel):
    """One row of an org's billing history, for the Super Admin's
    Organizations detail view — see org_payment.py's docstring on why
    this table exists and what "no rows at all" tells you (the org was
    never through self-checkout; either it's still on its original trial
    or a Super Admin activated it manually)."""
    id: uuid.UUID
    plan: OrgPlan
    amount: int  # paise — the TOTAL charged ((base - discount) + gst + gateway fee)
    base_amount: int
    gst_amount: int
    gateway_fee_amount: int
    discount_amount: int = 0  # paise — 0 whenever no coupon was applied
    currency: str
    # Both None for a checkout that never touched Razorpay at all — its
    # total came to exactly 0 (a 100%-off coupon) and was activated
    # directly, see billing.py's create_checkout.
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    status: OrgPaymentStatus
    created_at: datetime
    paid_at: datetime | None = None

    class Config:
        from_attributes = True


class PlanPrice(BaseModel):
    plan: OrgPlan
    monthly_price: int  # paise — the plan's own base price, see PlatformSettings.price_*_monthly
    # Breakdown computed from PlatformSettings' CURRENT gst/gateway-fee
    # toggle+rate at the moment this was requested — purely informational
    # (so the upgrade screen never surprises someone with a bigger charge
    # than shown), not locked to anything. gst_amount/gateway_fee_amount
    # are 0 whenever that charge is currently disabled.
    gst_amount: int
    gateway_fee_amount: int
    total_amount: int  # monthly_price + gst_amount + gateway_fee_amount — what checkout actually charges right now
    user_limit: int  # PLAN_USER_LIMITS — shown alongside price on the upgrade screen
    course_limit: int | None  # PLAN_COURSE_LIMITS — None = unlimited (Enterprise)


class PricingOut(BaseModel):
    """GET /billing/pricing — public (no auth needed): the trial-ended
    upgrade screen needs this before the suspended org's token is even
    useful for anything else, and the registration page can use it too to
    advertise the trial length. Only plans with a non-zero price are
    listed — see PlatformSettings.price_*_monthly's docstring on 0 meaning
    "not self-checkout-sellable"."""
    trial_days: int
    razorpay_key_id: str | None  # None = Razorpay isn't configured yet; frontend hides the Pay button
    plans: list[PlanPrice]


class CheckoutRequest(BaseModel):
    plan: OrgPlan
    coupon_code: str | None = None


class CheckoutOut(BaseModel):
    """What the frontend hands straight to Razorpay's Checkout widget —
    `amount` is the TOTAL Razorpay will actually charge. base_amount/
    gst_amount/gateway_fee_amount/discount_amount are the same breakdown
    that gets locked into the resulting OrgPayment row, included here
    purely so the frontend can show it before the Checkout modal opens.
    gst_amount/gateway_fee_amount are already computed on the
    post-discount base (see billing.py's create_checkout).

    activated=True is the other case: the total came to exactly 0 (a
    100%-off coupon, most likely), so create_checkout skipped Razorpay
    entirely and already activated the plan right there — razorpay_*
    are both None then, and the frontend must NOT open the Checkout
    widget (there's no order to pay); it just treats this as done."""
    razorpay_order_id: str | None = None
    razorpay_key_id: str | None = None
    amount: int  # paise — total
    base_amount: int
    gst_amount: int
    gateway_fee_amount: int
    discount_amount: int = 0
    currency: str
    plan: OrgPlan
    activated: bool = False


class CouponValidateRequest(BaseModel):
    """POST /billing/coupons/validate — live feedback for the "Apply
    coupon" field on the upgrade screen, before the Org Admin commits to
    checkout. Same checks create_checkout itself runs (coupon_service is
    the single source of truth both call), so a code accepted here is
    guaranteed to still be accepted a moment later at checkout, modulo a
    last-second race against the coupon's own usage limit."""
    plan: OrgPlan
    coupon_code: str


class CouponValidateOut(BaseModel):
    valid: bool
    discount_amount: int = 0  # paise, computed against the plan's current base price
    message: str | None = None  # set when valid=False — safe to show directly


class VerifyPaymentRequest(BaseModel):
    """The three fields Razorpay Checkout's success callback hands the
    frontend — see billing.py's verify_payment for how the signature is
    checked server-side before any of this is trusted."""
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class VerifyPaymentOut(BaseModel):
    activated: bool
    plan: OrgPlan


# ---------- Super Admin's own coupon management (org-subscription coupons) ----------

class CouponCreate(BaseModel):
    code: str
    discount_type: DiscountType
    discount_value: int  # 1-100 for PERCENT, paise for FLAT
    applicable_plans: list[str] = []  # empty = every plan
    applicable_org_ids: list[uuid.UUID] = []  # empty = every org
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    max_redemptions: int | None = None
    per_org_limit: int | None = 1
    active: bool = True


class CouponUpdate(BaseModel):
    """Every field optional — only what's sent gets changed. 'code'
    deliberately isn't editable (a code already handed out shouldn't
    silently change meaning); deactivate and create a new one instead."""
    discount_type: DiscountType | None = None
    discount_value: int | None = None
    applicable_plans: list[str] | None = None
    applicable_org_ids: list[uuid.UUID] | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    max_redemptions: int | None = None
    per_org_limit: int | None = None
    active: bool | None = None


class CouponOut(BaseModel):
    id: uuid.UUID
    code: str
    discount_type: DiscountType
    discount_value: int
    applicable_plans: list[str]
    applicable_org_ids: list[uuid.UUID]
    starts_at: datetime | None
    ends_at: datetime | None
    max_redemptions: int | None
    per_org_limit: int | None
    active: bool
    created_at: datetime
    # Service-populated (not a real column) — total redemptions so far,
    # for the Super Admin's usage-reporting view.
    redemption_count: int = 0

    class Config:
        from_attributes = True


class CouponRedemptionOut(BaseModel):
    """One row of a coupon's own usage history — which org used it and
    how much it saved them, for the Super Admin's reporting view."""
    id: uuid.UUID
    org_id: uuid.UUID
    org_name: str
    payment_id: uuid.UUID
    discount_amount: int
    redeemed_at: datetime
