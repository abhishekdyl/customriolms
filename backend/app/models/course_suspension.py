import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CourseSuspension(Base):
    """One period during which a participant — any role shown on the
    Participants list (Learner, Teacher, even an Org/Super Admin; unlike
    removal via course_service.remove_participant, suspension is
    reversible and purely course-scoped, so it isn't limited to the same
    "directly assigned" participants that feature is) was blocked from
    this one course — see course_service.is_suspended_now /
    learn_service.assigned_course_or_404's gate.

    Deliberately a LOG, not a single toggle or a one-row-per-user table
    like CourseDueOverride: suspending always INSERTS a new row rather
    than overwriting a previous one, so the full history of
    "suspended from X to Y" periods for this (course, user) survives
    every later suspend/unsuspend — this is what keeps that history, not
    a side table.

    suspended_until = NULL means "suspended indefinitely, until someone
    ends it". Ending a suspension early (course_service.end_suspension)
    just sets suspended_until to the current time on whichever row is
    open — there's deliberately no separate boolean "is this active"
    column to keep in sync: course_service.is_suspended_now resolves
    "currently suspended" straight from suspended_from/suspended_until
    against now, for any row.
    """
    __tablename__ = "course_suspensions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    suspended_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    suspended_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False,
    )
