import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ReferralAward(Base):
    """One successful referral payout — referrer_user_id earned `points`
    because referred_user_id (who typed referrer_user_id's own
    referral_code while registering, see User.referred_by_user_id) was
    approved into this org.

    Awarded at APPROVAL time (users.update_user_status flipping
    INVITED -> ACTIVE), never at raw signup — a self-registered account
    sits INVITED until an Org Admin approves it, and can instead be
    rejected (soft-deleted to DEACTIVATED, the existing DELETE
    /users/{id}); paying out the instant someone merely *submits* a
    signup form would reward a referral that never actually became a
    real member, including a spammed/fake one.

    `referred_user_id` is unique: a given referred user can only ever
    pay out once, however many times their status gets touched after
    that first approval (re-suspending/re-activating isn't a second
    referral). `points` is a snapshot of org.referral_points at award
    time, not re-read from the org on every leaderboard computation —
    so a later change to that setting doesn't retroactively rewrite
    history, same reasoning CourseSuspension's own fields are a log
    rather than a single mutable value.

    Summed straight into learn_service.points_by_user alongside
    module/course/quiz points — this is the only source of leaderboard
    points that isn't itself derived from a *learning* event.
    """
    __tablename__ = "referral_awards"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    referrer_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    referred_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, unique=True)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False,
    )
