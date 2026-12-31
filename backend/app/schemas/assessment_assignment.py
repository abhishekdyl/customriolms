import uuid
from datetime import datetime

from pydantic import BaseModel, model_validator

from app.models.assessment_assignment import AssignmentStatus, AssignmentTargetType


class AssignmentTargetIn(BaseModel):
    target_type: AssignmentTargetType
    # Required for TEAM/GROUP/COURSE/USER, must be absent for ALL_USERS —
    # see _validate below.
    target_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def _validate(self):
        if self.target_type == AssignmentTargetType.ALL_USERS:
            if self.target_id is not None:
                raise ValueError("ALL_USERS targets don't take a target_id")
        elif self.target_id is None:
            raise ValueError(f"{self.target_type.value} targets need a target_id")
        return self


class AssignmentTargetOut(BaseModel):
    id: uuid.UUID
    target_type: AssignmentTargetType
    target_id: uuid.UUID | None

    class Config:
        from_attributes = True


class AssessmentAssignmentIn(BaseModel):
    """Shared by create and update — same full-replace convention as
    AssessmentUpdate (the assignment UI always has the whole thing
    loaded, targets included, before saving)."""
    start_at: datetime | None = None
    due_at: datetime | None = None
    end_at: datetime | None = None
    late_submission_allowed: bool = False
    max_attempts_override: int | None = None
    targets: list[AssignmentTargetIn] = []

    @model_validator(mode="after")
    def _validate(self):
        if not self.targets:
            raise ValueError("An assignment needs at least one target (All Users/Team/Group/Course/Individual Users)")
        if self.max_attempts_override is not None and self.max_attempts_override < 1:
            raise ValueError("max_attempts_override must be at least 1")
        if self.start_at and self.end_at and self.start_at >= self.end_at:
            raise ValueError("start_at must be before end_at")
        if self.due_at and self.end_at and self.due_at > self.end_at:
            raise ValueError("due_at can't be after end_at")
        return self


class AssessmentAssignmentOut(BaseModel):
    id: uuid.UUID
    assessment_id: uuid.UUID
    status: AssignmentStatus
    # Derived, not stored — see AssessmentAssignment's own docstring on
    # why "Scheduled"/"Active"/"Closed" come from the dates rather than
    # a 3rd/4th status value.
    availability_state: str
    start_at: datetime | None
    due_at: datetime | None
    end_at: datetime | None
    late_submission_allowed: bool
    max_attempts_override: int | None
    targets: list[AssignmentTargetOut]
    eligible_user_count: int
    created_at: datetime

    class Config:
        from_attributes = True


class MyAssignmentOut(BaseModel):
    """Phase 5's own 'My Assessments'/course-embedded listing row — one
    per assignment this learner is eligible for, with just enough of
    the assessment and their own latest-attempt state to drive the
    Available/In Progress/Completed/Expired tabs client-side (no
    separate stored category — same "derive it, don't store a 5th
    status value" reasoning used throughout this feature). course_ids
    carries every COURSE-type target's id so the course-embedded
    Assessments tab can filter this same list down to one course
    without a second, course-scoped endpoint."""
    assignment_id: uuid.UUID
    assessment_id: uuid.UUID
    assessment_name: str
    total_marks: int
    passing_marks: int
    duration_minutes: int | None
    availability_state: str
    start_at: datetime | None
    due_at: datetime | None
    end_at: datetime | None
    max_attempts: int
    attempts_used: int
    my_latest_attempt_id: uuid.UUID | None
    my_latest_attempt_status: str | None
    course_ids: list[uuid.UUID]
