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
    # The browser's own File.name/File.type at upload time — the
    # frontend already has these for free (no extra round trip), and
    # persisting them alongside file_key is what lets to_answer_out
    # serve the file back out with its real Content-Type/filename
    # instead of guessing from the extension-less content-addressed key.
    file_name: str | None = None
    file_mimetype: str | None = None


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
    # The original upload's name/content-type (see the model's own
    # docstring) — round-tripped back to the learner too, not just used
    # server-side to build file_url/file_download_url, so that resuming
    # an in-progress attempt and autosaving again doesn't send these
    # back as null and blank out what upload_attempt_answer_file set.
    file_name: str | None
    file_mimetype: str | None
    # Fresh presigned (or local-storage) GET url for file_key, rebuilt on
    # every read the same way a Module's own file_url is (see
    # storage_service's docstring) — never stored, so a grader/learner
    # always gets a link that still works even if the backend is on R2.
    # file_url opens it inline; file_download_url (force_download=True)
    # is the same object with a "save this" disposition — both always
    # present whenever file_key is, grading status doesn't hide either.
    file_url: str | None
    file_download_url: str | None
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
    username: str | None = None
    user_email: str | None = None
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


class AttemptFileUploadOut(BaseModel):
    """Response for POST .../answers/{question_id}/upload — the learner-
    side counterpart of question_banks.py's ImageUploadOut. The frontend
    puts file_key straight into its next autosave/submit payload (see
    AttemptAnswerIn.file_key) and uses file_url just to show/confirm
    what was uploaded."""
    file_key: str
    file_name: str
    file_url: str | None
    file_download_url: str | None
