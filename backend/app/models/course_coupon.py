import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.coupon import DiscountType  # same PERCENT/FLAT shape, shared enum


class CourseCouponScope(str, enum.Enum):
    COURSE = "course"  # one specific course only — course_id must be set
    ORG_WIDE = "org_wide"  # any of this org's paid courses — course_id is None


class CourseCoupon(Base):
    """An Org Admin's own discount code for PAID COURSE ENROLMENT
    (courses.py's POST /courses/{id}/enrol/checkout) — NOT for org
    subscription checkout; see Coupon for that (Super Admin-owned,
    platform-wide). Tenant table (per-org schema, like courses/
    course_enrolment_payments themselves — see app.core.tenancy.
    SHARED_TABLES's own comment on why those two are NOT shared), so
    `code` is only unique WITHIN one org's own schema — two different
    orgs can each have their own "SAVE20".

    scope=ORG_WIDE applies to any of this org's own paid courses;
    scope=COURSE applies to just course_id. max_redemptions=None =
    unlimited total uses; per_user_limit=None = unlimited uses by the
    same learner (both counted from CourseCouponRedemption rows, only
    ones tied to a PAID CourseEnrolmentPayment). starts_at/ends_at both
    nullable — None means no bound on that side."""
    __tablename__ = "course_coupons"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    # Stored upper-cased (coupon_service normalizes on both create and
    # lookup), unique per-org (schema-scoped, not a global constraint).
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    discount_type: Mapped[DiscountType] = mapped_column(Enum(DiscountType, name="coursediscounttype"), nullable=False)
    discount_value: Mapped[int] = mapped_column(Integer, nullable=False)
    scope: Mapped[CourseCouponScope] = mapped_column(Enum(CourseCouponScope, name="coursecouponscope"), nullable=False)
    course_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=True)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    max_redemptions: Mapped[int | None] = mapped_column(Integer, nullable=True)
    per_user_limit: Mapped[int | None] = mapped_column(Integer, default=1, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class CourseCouponRedemption(Base):
    """Audit trail — one row per paid-enrolment checkout that actually
    went through with a coupon applied, written the moment the matching
    CourseEnrolmentPayment flips to PAID (course_service.
    activate_course_payment). Never edited after insert. Tenant table,
    same reasoning as CourseCoupon above."""
    __tablename__ = "course_coupon_redemptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    coupon_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("course_coupons.id"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    payment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("course_enrolment_payments.id"), nullable=False, unique=True)
    discount_amount: Mapped[int] = mapped_column(Integer, nullable=False)  # paise, actually applied
    redeemed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
