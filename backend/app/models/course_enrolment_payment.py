import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CourseEnrolmentPaymentStatus(str, enum.Enum):
    CREATED = "created"  # Razorpay order created, checkout not completed yet
    PAID = "paid"
    FAILED = "failed"


class CourseEnrolmentPayment(Base):
    """One row per paid-enrolment checkout attempt — same shape and
    lifecycle as OrgPayment (see that model's docstring), just scoped to
    a single course/learner instead of an org/plan. Created the moment
    POST /courses/{id}/enrol/checkout mints a Razorpay order, then moved
    to PAID or FAILED by whichever of /courses/{id}/enrol/verify (the
    client-side redirect callback) or courses.py's own
    /courses/webhook/razorpay/{org_id} (that org's own Razorpay webhook —
    see that function) hears about it first. Paying enrols the learner
    (course_service.activate_course_payment adds them to
    Course.assigned_user_ids); nothing else about the course changes."""
    __tablename__ = "course_enrolment_payments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)

    # Paise — same convention as OrgPayment.amount.
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)

    # Nullable: a checkout whose total lands at exactly 0 (e.g. a
    # 100%-off coupon) never goes through Razorpay at all — see
    # courses.py's create_course_enrol_checkout — so there's no order
    # to record.
    razorpay_order_id: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    razorpay_signature: Mapped[str | None] = mapped_column(String(200), nullable=True)

    status: Mapped[CourseEnrolmentPaymentStatus] = mapped_column(
        Enum(CourseEnrolmentPaymentStatus, name="courseenrolmentpaymentstatus"),
        default=CourseEnrolmentPaymentStatus.CREATED, nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Set together, at checkout time, by coupon_service.apply_course_coupon
    # — same reasoning as OrgPayment's own coupon_id/discount_amount (see
    # that model's comment). amount above is already net of this discount.
    coupon_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("course_coupons.id"), nullable=True)
    discount_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
