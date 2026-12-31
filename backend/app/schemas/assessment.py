import uuid

from pydantic import BaseModel, model_validator

from app.models.assessment import AssessmentStatus, MultiAttemptRule, ResultVisibility
from app.models.module import QuestionType
from app.schemas.question import OptionIn


class AssessmentQuestionIn(BaseModel):
    """Same validation shape as QuestionIn (schemas/question.py), minus
    the WATCH-module-only trigger_time_sec/timer_seconds fields (an
    Assessment question is never placed inside a video) — plus points/
    negative_marks per question, since an assessment's marks are a
    per-question thing (doc: "har question ke marks define honge"),
    not a flat module-quiz count. FILE_UPLOAD needs neither options nor
    accepted_answers — it's always graded by a human."""
    type: QuestionType = QuestionType.MCQ
    text: str | None = None
    image_key: str | None = None
    options: list[OptionIn] = []
    correct_option_id: str | None = None
    accepted_answers: list[str] = []
    points: int = 1
    negative_marks: int | None = None

    @model_validator(mode="after")
    def _validate_shape(self):
        if not (self.text or "").strip() and not self.image_key:
            raise ValueError("A question needs text, an image, or both")
        if self.type in (QuestionType.MCQ, QuestionType.TRUE_FALSE):
            if len(self.options) < 2:
                raise ValueError("An MCQ/True-False question needs at least 2 options")
            if self.type is QuestionType.TRUE_FALSE and len(self.options) != 2:
                raise ValueError("A True/False question needs exactly 2 options")
            ids = [o.id for o in self.options]
            if len(set(ids)) != len(ids):
                raise ValueError("Option ids must be unique within a question")
            if self.correct_option_id not in ids:
                raise ValueError("correct_option_id must match one of the options' ids")
        elif self.type is QuestionType.SHORT_ANSWER:
            if not any((a or "").strip() for a in self.accepted_answers):
                raise ValueError("A short-answer question needs at least one accepted answer")
        # FILE_UPLOAD: no further shape to validate — just text/image + points.
        if self.points < 1:
            raise ValueError("points must be at least 1")
        if self.negative_marks is not None and self.negative_marks < 0:
            raise ValueError("negative_marks can't be negative")
        return self


class AssessmentQuestionOut(BaseModel):
    id: uuid.UUID
    position: int
    type: QuestionType
    text: str | None
    image_key: str | None
    options: list[dict]
    correct_option_id: str | None
    accepted_answers: list[str]
    points: int
    negative_marks: int | None

    class Config:
        from_attributes = True


class AssessmentSettingsIn(BaseModel):
    """Step 3 ("Assessment Settings") of the doc's own admin flow —
    split out from AssessmentCreate/AssessmentUpdate only for readability;
    both embed this inline, not as a nested JSON blob, since every one of
    these is a real column on Assessment."""
    passing_marks: int = 0
    duration_minutes: int | None = None
    max_attempts: int = 1
    negative_marking: bool = False
    negative_marks_per_wrong: int = 0
    shuffle_questions: bool = False
    result_visibility: ResultVisibility = ResultVisibility.IMMEDIATE
    allow_answer_review: bool = True
    multi_attempt_rule: MultiAttemptRule = MultiAttemptRule.HIGHEST

    @model_validator(mode="after")
    def _validate(self):
        if self.passing_marks < 0:
            raise ValueError("passing_marks can't be negative")
        if self.duration_minutes is not None and self.duration_minutes <= 0:
            raise ValueError("duration_minutes must be positive when set")
        if self.max_attempts < 1:
            raise ValueError("max_attempts must be at least 1")
        if self.negative_marks_per_wrong < 0:
            raise ValueError("negative_marks_per_wrong can't be negative")
        return self


class AssessmentCreate(AssessmentSettingsIn):
    name: str
    description: str | None = None
    instructions: str | None = None
    category_id: uuid.UUID | None = None
    skill_ids: list[uuid.UUID] = []
    cert_template_id: uuid.UUID | None = None
    questions: list[AssessmentQuestionIn] = []

    @model_validator(mode="after")
    def _validate_name(self):
        if not self.name.strip():
            raise ValueError("name is required")
        return self


class AssessmentUpdate(AssessmentSettingsIn):
    """Same shape as create — a PUT, not a PATCH: the admin's builder UI
    always has the full assessment loaded before saving, same convention
    as course_service.update_module's own full-replace update."""
    name: str
    description: str | None = None
    instructions: str | None = None
    category_id: uuid.UUID | None = None
    skill_ids: list[uuid.UUID] = []
    cert_template_id: uuid.UUID | None = None
    questions: list[AssessmentQuestionIn] = []

    @model_validator(mode="after")
    def _validate_name(self):
        if not self.name.strip():
            raise ValueError("name is required")
        return self


class AssessmentOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    instructions: str | None
    category_id: uuid.UUID | None
    status: AssessmentStatus
    version: int
    passing_marks: int
    duration_minutes: int | None
    max_attempts: int
    negative_marking: bool
    negative_marks_per_wrong: int
    shuffle_questions: bool
    result_visibility: ResultVisibility
    allow_answer_review: bool
    multi_attempt_rule: MultiAttemptRule
    skill_ids: list[uuid.UUID]
    cert_template_id: uuid.UUID | None
    total_marks: int  # sum of questions[].points — not a stored column, computed on read
    questions: list[AssessmentQuestionOut]

    class Config:
        from_attributes = True


class AssessmentSummaryOut(BaseModel):
    """List-view row — no questions, same "list is lighter than detail"
    convention as CourseOut vs. the full course-editor payload."""
    id: uuid.UUID
    name: str
    status: AssessmentStatus
    version: int
    passing_marks: int
    total_marks: int
    question_count: int
    category_id: uuid.UUID | None

    class Config:
        from_attributes = True
