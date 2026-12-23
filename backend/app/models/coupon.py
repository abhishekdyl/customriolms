import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import ARRAY, Boolean, DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class DiscountType(str, enum.Enum):
    PERCENT = "percent"
    FLAT = "flat"


class Coupon(Base):
    """A Super Admin-created discount code for ORG SUBSCRIPTION checkout
    (billing.py's POST /billing/checkout) — NOT for course enrolment; see
    CourseCoupon for that (an Org Admin's own coupon, scoped to their own
    org's paid courses). Shared table (platform-wide, like orgs/users —
    see app.core.tenancy.SHARED_TABLES), since a Super Admin manages
    these across every org from one screen and no single org's own
    schema should carry a copy.

    applicable_plans/applicable_org_ids empty list = no restriction on
    that axis (any plan / any org) — see coupon_service.validate_coupon
    for exactly how each is checked. discount_type=PERCENT's
    discount_value is 1-100; FLAT's is paise (same convention as
    OrgPayment.amount). max_redemptions=None = unlimited total uses
    across every org; per_org_limit=None = unlimited uses BY THE SAME
    org (both counted from CouponRedemption rows, only ones tied to a
    PAID OrgPayment — see that model's docstring on why). starts_at/
    ends_at both nullable — None means no bound on that side."""
    __tablename__ = "coupons"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Stored upper-cased (coupon_service normalizes on both create and
    # lookup) so "save20"/"SAVE20" are always the same code.
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    discount_type: Mapped[DiscountType] = mapped_column(Enum(DiscountType, name="discounttype"), nullable=False)
    discount_value: Mapped[int] = mapped_column(Integer, nullable=False)
    applicable_plans: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    applicable_org_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list, nullable=False)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    max_redemptions: Mapped[int | None] = mapped_column(Integer, nullable=True)
    per_org_limit: Mapped[int | None] = mapped_column(Integer, default=1, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class CouponRedemption(Base):
    """Audit trail — one row per org-subscription checkout that actually
    went through with a coupon applied, written the moment the matching
    OrgPayment flips to PAID (billing.py's _activate_from_payment), same
    "only once money is real" timing CourseCouponRedemption uses. Never
    edited after insert, same spirit as OrgPayment itself. Shared table
    (Coupon/OrgPayment are both shared, so this always joins straight
    back to either with no cross-schema concern)."""
    __tablename__ = "coupon_redemptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    coupon_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("coupons.id"), nullable=False, index=True)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    payment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("org_payments.id"), nullable=False, unique=True)
    discount_amount: Mapped[int] = mapped_column(Integer, nullable=False)  # paise, actually applied
    redeemed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
