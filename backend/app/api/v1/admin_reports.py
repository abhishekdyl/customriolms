import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.admin_report import (
    CertificateGivenRowOut, CourseProgressReportOut, ResourceUsedRowOut, SkillAchievementRowOut,
)
from app.services import admin_reports_service

# The 4 new report types for the "All Reports" page — same reports.view
# capability as the standalone Analytics page/its own "Combine Reports"
# tab (see frontend's All Reports page), since all 5 are read-only views
# of the same kind of org data, not a new permission tier.
router = APIRouter(
    prefix="/api/v1/admin-reports", tags=["admin-reports"],
    dependencies=[Depends(require_capability("reports.view"))],
)


@router.get("/course-progress", response_model=CourseProgressReportOut)
async def get_course_progress_report(
    course_id: uuid.UUID = Query(..., description="Which course's own report to pull — required"),
    team_id: uuid.UUID | None = Query(default=None, description="Narrow to one team's members"),
    group_id: uuid.UUID | None = Query(default=None, description="Narrow to one course group's members"),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Per-enrolled-learner status (Not started/In progress/Completed),
    per-module Complete/Incomplete, and average quiz score, for one
    course. team_id/group_id narrow further within whatever the viewer
    can already see (same precedence as /api/v1/reports' own ?team_id=)."""
    return await admin_reports_service.course_progress_report(db, current_user, course_id, team_id, group_id)


@router.get("/certificates-given", response_model=list[CertificateGivenRowOut])
async def get_certificates_given_report(
    user_id: uuid.UUID | None = Query(default=None, description="Narrow to one learner's own certificates"),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Every certificate issued, newest first — who, which course, when."""
    return await admin_reports_service.certificates_given_report(db, current_user, user_id)


@router.get("/resources-used", response_model=list[ResourceUsedRowOut])
async def get_resources_used_report(
    course_id: uuid.UUID | None = Query(default=None, description="Narrow to one course's own resources"),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Every WATCH/READ/SCORM module across the org (or one course),
    with how many of its enrolled learners have actually opened it."""
    return await admin_reports_service.resources_used_report(db, current_user, course_id)


@router.get("/skill-gaps", response_model=list[SkillAchievementRowOut])
async def get_skill_achievement_report(
    course_id: uuid.UUID | None = Query(default=None, description="Narrow to one course"),
    team_id: uuid.UUID | None = Query(default=None, description="Narrow to one team's members"),
    group_id: uuid.UUID | None = Query(default=None, description="Narrow to one course group's members"),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Per course, per enrolled learner, which of that course's tagged
    skills they've actually achieved (module completed with a passing
    grade) — not the org-wide average-score gap view Recognition &
    Engagement's own Skills Gap Analysis tab shows; this is a per-
    learner achievement listing instead."""
    return await admin_reports_service.skill_achievement_report(db, current_user, course_id, team_id, group_id)
