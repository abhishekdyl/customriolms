import uuid
from datetime import datetime

from pydantic import BaseModel

from app.models.assessment_attempt import AttemptStatus


class AttemptAnswerIn(BaseModel):
    """One answer in an autosave/submit payload — question_id identifies
    which AssessmentAttemptAnswer row to update (matched against its own
    snapshot question_id, not a live assessment_questions row — see that
    model's own docstring)."""
    question_id: uuid.UUID
    selected_option_id: str | None = None
    text_answer: str | None = None
    file_key: str | None = None


class AttemptAutosaveIn(BaseModel):
    answers: list[AttemptAnswerIn]


class AttemptAnswerOut(BaseModel):
    """Learner-facing — no correct_option_id/accepted_answers (that
    would leak the answer key mid-attempt); those only appear once
    Assessment.allow_answer_review is true AND the attempt is no
    longer IN_PROGRESS (see assessment_attempt_service.to_answer_out)."""
    id: uuid.UUID
    question_id: uuid.UUID | None
    position: int
    question_type: str
    question_text: str | None
    question_image_key: str | None
    options: list[dict]
    points: int
    selected_option_id: str | None
    text_answer: str | None
    file_key: str | None
    is_correct: bool | None
    awarded_points: int | None
    needs_manual_review: bool
    # Only populated for a reviewable, finished attempt (see above) —
    # None otherwise, including while IN_PROGRESS.
    correct_option_id: str | None = None
    accepted_answers: list[str] | None = None


class AttemptOut(BaseModel):
    id: uuid.UUID
    assessment_id: uuid.UUID
    assignment_id: uuid.UUID
    attempt_number: int
    assessment_version: int
    status: AttemptStatus
    started_at: datetime
    submitted_at: datetime | None
    score_percent: int | None
    earned_points: int | None
    total_points: int | None
    passed: bool | None
    answers: list[AttemptAnswerOut]

    class Config:
        from_attributes = True


class AttemptSummaryOut(BaseModel):
    """List-view row for 'My Assessments'/'Attempts & Submissions' — no
    per-question answers. user_id/user_name are only meaningful on the
    admin-side 'by-assignment' listing (Phase 5's Participant/Attempt
    reports need to show WHO, not just attempt #N) — the learner's own
    'mine' listing sets user_name to their own name too, for the same
    shape, but the frontend never needs to show it back to them."""
    id: uuid.UUID
    assessment_id: uuid.UUID
    assessment_name: str
    assignment_id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    attempt_number: int
    status: AttemptStatus
    started_at: datetime
    submitted_at: datetime | None
    score_percent: int | None
    passed: bool | None

    class Config:
        from_attributes = True


class EligibilityOut(BaseModel):
    """Answers the doc's own 'Assignment Eligibility Check → Date & Time
    Check → Attempt Limit Check' sequence in one shot, before the
    learner ever sees the Instructions screen."""
    eligible: bool
    reason: str | None = None  # human-readable, shown as-is if not eligible
    attempts_used: int
    max_attempts: int
    attempts_remaining: int


class GradeAnswerIn(BaseModel):
    answer_id: uuid.UUID
    is_correct: bool
    awarded_points: int
