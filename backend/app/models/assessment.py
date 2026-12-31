import enum
import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, str_enum_column
from app.models.module import QuestionType


class AssessmentStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class ResultVisibility(str, enum.Enum):
    IMMEDIATE = "immediate"  # learner sees score the moment they submit
    LATER = "later"          # admin reveals it later (e.g. once grading of a Pending Evaluation attempt finishes)


class MultiAttemptRule(str, enum.Enum):
    """Which of a learner's several attempts counts as their official
    result for an assignment — see AssessmentAttempt (Phase 3)."""
    HIGHEST = "highest"
    LATEST = "latest"
    FIRST = "first"


class Assessment(Base):
    """
    An independent, course-optional test — the "what to test" half of
    the Assessment/Assignment/Attempt split agreed with the org admin
    (see the planning doc's own point 2: keeping these three concerns
    separate is the single most important architectural rule here).
    An Assessment has no course_id of its own: how it's reached (a
    Team, a Group, "all users", individually, or embedded inside a
    Course) is entirely AssessmentAssignment's job (Phase 2) — a course
    is just one more access route, never special-cased here, and a
    result is never duplicated into the course it happened to be
    reached through.

    Deliberately NOT built in this first pass (kept simple until a real
    need shows up):
    - A separate AssessmentVersion snapshot table. `version` below is
      bumped whenever a PUBLISHED assessment's questions or scoring
      settings are edited again, for admin-facing "this attempt was
      against v2" reporting — but correctness doesn't depend on it:
      every attempt's own answers are frozen at submit time (same
      "snapshot, not a live join" convention as QuizAttempt.answers_json
      already uses for module quizzes), so editing a published
      assessment later can never retroactively change what a past
      attempt shows or how it was scored.
    - auto-save (the doc's own example only ever shows "Yes" for this)
      is just how the learner-side attempt UI behaves (Phase 3/5), not
      a per-assessment setting to store.
    """
    __tablename__ = "assessments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Reuses the existing course Category tag rather than a
    # assessment-specific one — same "Programming"/"Compliance"-style
    # tagging either way, and one fewer admin screen to maintain.
    category_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("categories.id"), nullable=True)

    status: Mapped[AssessmentStatus] = mapped_column(str_enum_column(AssessmentStatus), default=AssessmentStatus.DRAFT)
    version: Mapped[int] = mapped_column(Integer, default=1)

    passing_marks: Mapped[int] = mapped_column(Integer, default=0)
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)  # null = untimed
    # The assessment's own default; AssessmentAssignment (Phase 2) may
    # override this per-assignment (doc's own "Maximum Attempts" appears
    # at both the assessment-settings AND availability-settings steps).
    max_attempts: Mapped[int] = mapped_column(Integer, default=1)

    negative_marking: Mapped[bool] = mapped_column(Boolean, default=False)
    negative_marks_per_wrong: Mapped[int] = mapped_column(Integer, default=0)
    shuffle_questions: Mapped[bool] = mapped_column(Boolean, default=False)
    result_visibility: Mapped[ResultVisibility] = mapped_column(str_enum_column(ResultVisibility), default=ResultVisibility.IMMEDIATE)
    allow_answer_review: Mapped[bool] = mapped_column(Boolean, default=True)
    multi_attempt_rule: Mapped[MultiAttemptRule] = mapped_column(str_enum_column(MultiAttemptRule), default=MultiAttemptRule.HIGHEST)

    # Recognition hooks, both confirmed in scope — same soft-reference
    # array convention as Module.skill_ids (see that column's own note
    # on why it's a plain array, not a join table). Crediting a skill /
    # issuing a certificate on a pass is Phase 3's job (the attempt
    # evaluation pipeline), not stored or computed here.
    skill_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)
    cert_template_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("cert_templates.id"), nullable=True)

    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    org: Mapped["Org"] = relationship()
    category: Mapped["Category | None"] = relationship(lazy="selectin")
    questions: Mapped[list["AssessmentQuestion"]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan", order_by="AssessmentQuestion.position", lazy="selectin"
    )


class AssessmentQuestion(Base):
    """Same shape as ModuleQuizQuestion/BankQuestion (see those models'
    own docstrings for why a shared question shape still gets its own
    table per owner, rather than one table with a nullable
    module_id/bank_id/assessment_id) — plus `points`/`negative_marks`
    moved here instead of a single assessment-wide value, since the doc
    calls for "har question ke marks define honge" (per-question marks,
    not one flat value).

    A FILE_UPLOAD question has no correct_option_id/accepted_answers at
    all — it's never auto-evaluated; AssessmentAttemptAnswer (Phase 3)
    is where that becomes "needs_manual_review"."""
    __tablename__ = "assessment_questions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("assessments.id"), nullable=False, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    type: Mapped[QuestionType] = mapped_column(str_enum_column(QuestionType), default=QuestionType.MCQ)
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    options_json: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    correct_option_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    accepted_answers: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    points: Mapped[int] = mapped_column(Integer, default=1)
    # Null = fall back to Assessment.negative_marks_per_wrong; set here
    # only to override that default for one specific question.
    negative_marks: Mapped[int | None] = mapped_column(Integer, nullable=True)

    assessment: Mapped["Assessment"] = relationship(back_populates="questions")
