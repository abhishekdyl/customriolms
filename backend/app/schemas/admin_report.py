"""The 4 new "All Reports" report types (Course Progress, Certificates
Given, Resources Used, Skill Gaps) — see app.services.admin_reports_
service's own module docstring for the design/scoping rules. "Combine
Reports" (the 5th type) reuses ReportsOut from app.schemas.report
unchanged — it's the exact same payload the standalone Analytics page
gets, just surfaced again as a tab inside the new All Reports page."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class CourseProgressModuleOut(BaseModel):
    """One column header for the Course Progress table's per-module
    block — id so the frontend can look up this module's own
    Complete/Incomplete value in each row's `module_complete` dict."""
    id: uuid.UUID
    title: str


class CourseProgressRowOut(BaseModel):
    user_id: uuid.UUID
    name: str
    email: str
    status: str  # "not_started" | "in_progress" | "completed" — no "failed": see this report's own scoping note
    module_complete: dict[str, bool]  # module id (str) -> Complete/Incomplete
    avg_score: int | None  # average of this learner's own per-module quiz scores on this course; None if no quiz module has been attempted yet


class CourseProgressReportOut(BaseModel):
    course_id: uuid.UUID
    course_title: str
    modules: list[CourseProgressModuleOut]
    rows: list[CourseProgressRowOut]


class CertificateGivenRowOut(BaseModel):
    user_id: uuid.UUID
    name: str
    email: str
    course_id: uuid.UUID
    course_title: str
    issued_at: datetime
    code: str


class ResourceUsedRowOut(BaseModel):
    course_id: uuid.UUID
    course_title: str
    module_id: uuid.UUID
    resource_name: str
    enrolled_count: int
    downloaded_count: int
    download_pct: int | None  # None when nobody's enrolled on this course yet
    last_downloaded_at: datetime | None


class SkillAchievementRowOut(BaseModel):
    course_id: uuid.UUID
    course_title: str
    user_id: uuid.UUID
    name: str
    email: str
    skill_names: list[str]  # [] if this learner hasn't achieved any of this course's skills yet
