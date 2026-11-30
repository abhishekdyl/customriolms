import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class TeamMembership(Base):
    """A learner (or any user) can belong to several teams at once — this
    is the real, many-to-many source of truth for "which teams is this
    user in", used everywhere that matters for correctness: course
    assignment/enrolment resolution (a user assigned via 2 of their
    teams to the same course still gets exactly ONE enrolment —
    _course_participants/list_my_courses dedupe by user id, never by
    team, so being in several assigned teams just means several reasons
    for the same one row, not several rows), Team Lead/report scoping,
    and the Teams/My Team pages' per-team member lists.

    User.team_id (a single, nullable FK, unchanged from before this
    table existed) is kept alongside this as a "primary team" — one of
    (usually the oldest of) this user's memberships, auto-maintained by
    team_service.py's add/remove helpers so it's never stale or
    orphaned. It exists purely for the handful of call sites that only
    ever wanted a single display value (a CSV's one team_name column,
    the profile page's one "Team" field, an invite's one starting team)
    and were never updated to show several — every one of those still
    works unchanged for a user with exactly one team, and simply shows
    their oldest team if they end up in more than one.
    """
    __tablename__ = "team_memberships"

    team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
