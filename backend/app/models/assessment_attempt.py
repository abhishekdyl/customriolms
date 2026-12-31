import enum
import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, str_enum_column
from app.models.module import QuestionType


class AttemptStatus(str, enum.Enum):
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"  # transient — assessment_attempt_service.submit_attempt moves straight past
    # this to PASSED/FAILED/PENDING_EVALUATION in the same call (grading
    # is synchronous today); kept as its own value for the one caller
    # that could legitimately see it mid-request, and so a future async
    # grading pipeline has somewhere to land without a schema change.
    PASSED = "passed"
    FAILED = "failed"
    PENDING_EVALUATION = "pending_evaluation"  # at least one answer (always FILE_UPLOAD; see AssessmentAttemptAnswer) needs a human
    ABANDONED = "abandoned"
    EXPIRED = "expired"


class AssessmentAttempt(Base):
    """
    The "user ne test kaise diya" half (see assessment.py's own
    docstring on why Assessment/Assignment/Attempt stay three separate
    things). "Not Started" from the doc's own status table isn't a row
    here at all — it's simply the absence of one, same as a module's
    "not started" state is the absence of a ModuleProgress row.

    Not marked ABANDONED/EXPIRED proactively by a scheduled job — there
    is no periodic scheduler in this codebase yet (Celery Beat isn't
    wired up anywhere). Instead, assessment_attempt_service._recompute_
    status is called lazily at the top of every read/autosave/resume
    action on an IN_PROGRESS attempt, so an attempt is never shown (or
    acted on) in a stale state even though nothing ticks in the
    background — same "derive it from what you already have at read
    time" reasoning as AssessmentAssignment.availability_state. Once a
    scheduler exists, the exact same recompute could also run
    proactively; nothing here would need to change.
    """
    __tablename__ = "assessment_attempts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    assessment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("assessments.id"), nullable=False, index=True)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessment_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    attempt_number: Mapped[int] = mapped_column(Integer, nullable=False)
    # Stamped from Assessment.version at start — admin-facing "this
    # attempt was against v2" labeling only; see Assessment.version's
    # own docstring on why correctness never depends on this (every
    # answer below is its own frozen snapshot regardless).
    assessment_version: Mapped[int] = mapped_column(Integer, nullable=False)

    status: Mapped[AttemptStatus] = mapped_column(str_enum_column(AttemptStatus), default=AttemptStatus.IN_PROGRESS)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Bumped on every autosave — the one thing _recompute_status needs
    # to tell "quiet because they're reading a long question" apart from
    # "quiet because they closed the tab and never came back" (the
    # doc's own point 6: don't mark Abandoned the instant a browser
    # closes).
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    score_percent: Mapped[int | None] = mapped_column(Integer, nullable=True)
    earned_points: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_points: Mapped[int | None] = mapped_column(Integer, nullable=True)
    passed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    # lazy="selectin" on both — async SQLAlchemy can't do an implicit
    # lazy-load after the fact (no greenlet to hop back into), so any
    # relationship a caller might read off an already-fetched attempt
    # needs to come back eager, same convention as Assessment.questions/
    # AssessmentAssignment.targets.
    assessment: Mapped["Assessment"] = relationship(lazy="selectin")
    assignment: Mapped["AssessmentAssignment"] = relationship(lazy="selectin")
    answers: Mapped[list["AssessmentAttemptAnswer"]] = relationship(
        back_populates="attempt", cascade="all, delete-orphan", order_by="AssessmentAttemptAnswer.position", lazy="selectin"
    )


class AssessmentAttemptAnswer(Base):
    """One row per question, created at attempt-start with the
    question's full content already copied in (same "snapshot, not a
    live join" convention as QuizAttempt.answers_json) — necessary here,
    not just nice-to-have, because assessment_service.update_assessment
    does a full delete-and-recreate of an assessment's AssessmentQuestion
    rows on every edit (their ids don't survive an edit at all, let
    alone a later one), so a live FK into assessment_questions would
    dangle the moment the assessment is next saved. question_id is kept
    as a plain, unconstrained UUID purely for same-session convenience
    (matching an answer back to its authored question while that
    question still exists) — never relied on to still resolve later,
    same reasoning as Certificate.course_id/assessment_id."""
    __tablename__ = "assessment_attempt_answers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("assessment_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    # Frozen question content:
    question_type: Mapped[QuestionType] = mapped_column(str_enum_column(QuestionType), nullable=False)
    question_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    question_image_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    options_json: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    correct_option_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    accepted_answers: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    points: Mapped[int] = mapped_column(Integer, default=1)
    negative_marks: Mapped[int] = mapped_column(Integer, default=0)  # already resolved (question override or assessment default) at snapshot time

    # The learner's own answer:
    selected_option_id: Mapped[str | None] = mapped_column(String(50), nullable=True)  # MCQ/TRUE_FALSE
    text_answer: Mapped[str | None] = mapped_column(Text, nullable=True)  # SHORT_ANSWER, or a FILE_UPLOAD caption/note
    file_key: Mapped[str | None] = mapped_column(String(500), nullable=True)  # FILE_UPLOAD
    # The original upload's name/content-type — file_key alone is a bare
    # filedir/xx/yy/<sha256> path with no extension, so without these
    # app/api/v1/files.py has nothing to serve the file back out as but
    # application/octet-stream (which browsers download rather than
    # render inline, breaking "Open"). Null for any answer uploaded
    # before this column existed; those fall back to the old guess.
    file_name: Mapped[str | None] = mapped_column(String(300), nullable=True)
    file_mimetype: Mapped[str | None] = mapped_column(String(150), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Evaluation:
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)  # null until graded; stays null for an ungraded FILE_UPLOAD
    awarded_points: Mapped[int | None] = mapped_column(Integer, nullable=True)
    needs_manual_review: Mapped[bool] = mapped_column(Boolean, default=False)  # always true for FILE_UPLOAD; never true otherwise today

    attempt: Mapped["AssessmentAttempt"] = relationship(back_populates="answers")
