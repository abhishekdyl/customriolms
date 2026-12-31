import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, str_enum_column


class AssignmentStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"


class AssignmentTargetType(str, enum.Enum):
    ALL_USERS = "all_users"
    TEAM = "team"
    GROUP = "group"    # CourseGroup — see that model's own docstring
    COURSE = "course"
    USER = "user"


class AssessmentAssignment(Base):
    """
    The "kisko test dena hai" half (see assessment.py's own docstring on
    why Assessment/Assignment/Attempt stay three separate things). One
    Assessment can have several of these — e.g. "Dev Team, right now"
    and "New hires, starting next Monday" are two different assignments
    of the SAME assessment, each with its own independent availability
    window and its own independent report (the planning doc's own
    point 8: "Assessment ke attempts, scores aur reports independent
    rahenge").

    "Scheduled" isn't its own stored status — PUBLISHED with a future
    start_at reads as "Scheduled" and PUBLISHED with start_at in the
    past (or none) reads as "Active"; assessment_assignment_service
    derives this label rather than storing a 3rd status value, same
    reasoning as not storing a separate "is this course live right now"
    flag elsewhere in this codebase — the dates are the one source of
    truth, a label computed from them can't drift out of sync with it.
    """
    __tablename__ = "assessment_assignments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)

    status: Mapped[AssignmentStatus] = mapped_column(str_enum_column(AssignmentStatus), default=AssignmentStatus.DRAFT)

    start_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # null = available the moment it's published
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # soft deadline — see late_submission_allowed
    end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # hard cutoff — null = never closes on its own
    late_submission_allowed: Mapped[bool] = mapped_column(Boolean, default=False)

    # Null = fall back to Assessment.max_attempts; set here only to
    # override it for this one assignment — the doc's own "Maximum
    # Attempts" setting appears at both Step 3 (assessment-wide default)
    # and Step 5 (per-assignment override), same relationship as
    # Module.threshold vs. a per-assignment override elsewhere in this
    # codebase.
    max_attempts_override: Mapped[int | None] = mapped_column(Integer, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    assessment: Mapped["Assessment"] = relationship()
    targets: Mapped[list["AssessmentAssignmentTarget"]] = relationship(
        back_populates="assignment", cascade="all, delete-orphan", lazy="selectin"
    )


class AssessmentAssignmentTarget(Base):
    """One row per audience selected on an assignment — "Development
    Team" + "PHP Developers Group" + "PHP Development Course" is 3 rows
    under the same assignment_id (the doc's own point 4 multi-target
    example). target_id is a soft reference (no per-row FK — same
    "validated at the API layer, not a real FK per element" convention
    as Course.assigned_user_ids/assigned_team_ids), null only for
    ALL_USERS, which needs no id at all.

    No separate assessment_assignment_users table — eligible users are
    resolved on demand (assessment_assignment_service.resolve_eligible_
    user_ids), same convention Course.assigned_team_ids/assigned_user_ids
    already uses: a materialized per-user table would need to be kept in
    sync with team/group membership changes forever after, and a plain
    set union at read time dedupes a user who's eligible via 2+ targets
    for free (the doc's own rule 5)."""
    __tablename__ = "assessment_assignment_targets"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessment_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_type: Mapped[AssignmentTargetType] = mapped_column(str_enum_column(AssignmentTargetType), nullable=False)
    target_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)

    assignment: Mapped["AssessmentAssignment"] = relationship(back_populates="targets")
