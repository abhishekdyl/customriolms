import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.course import CourseGroupAdminOut, CourseGroupAssignIn, CourseGroupCreateIn
from app.services.course_service import (
    assign_course_group, create_independent_course_group, delete_course_group_by_id, list_all_course_groups,
)

# Org-wide Course Groups (Learning Management section) — a group can
# now be created independent of any course and assigned/unassigned
# later, rather than only ever existing nested inside one course's own
# page (the per-course "Groups" tab, still at
# /courses/{course_id}/groups in courses.py, is untouched and keeps
# working exactly as before for a group that IS assigned). Same
# capability gate as those nested routes — groups gate module content
# and set a group-wide due date once assigned, so they're course
# *configuration*, not just a reporting view.
router = APIRouter(prefix="/api/v1/course-groups", tags=["course-groups"])


@router.get("", response_model=list[CourseGroupAdminOut], dependencies=[Depends(require_capability("courses.manage_content"))])
async def list_course_groups_admin(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await list_all_course_groups(db, current_user.org_id)


@router.post("", response_model=CourseGroupAdminOut, status_code=201, dependencies=[Depends(require_capability("courses.manage_content"))])
async def create_course_group_admin(body: CourseGroupCreateIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await create_independent_course_group(db, current_user.org_id, body)


@router.patch("/{group_id}/assign", response_model=CourseGroupAdminOut, dependencies=[Depends(require_capability("courses.manage_content"))])
async def assign_course_group_admin(
    group_id: uuid.UUID, body: CourseGroupAssignIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    return await assign_course_group(db, current_user.org_id, group_id, body)


@router.delete("/{group_id}", status_code=204, dependencies=[Depends(require_capability("courses.manage_content"))])
async def delete_course_group_admin(group_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    await delete_course_group_by_id(db, current_user.org_id, group_id)
