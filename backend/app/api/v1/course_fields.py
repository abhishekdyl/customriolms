import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.course_field import CourseFieldCreate, CourseFieldOut, CourseFieldUpdate
from app.services import course_field_service as svc

router = APIRouter(
    prefix="/api/v1/org-course-fields", tags=["org-course-fields"],
    dependencies=[Depends(require_capability("course_fields.manage"))],
)


@router.get("", response_model=list[CourseFieldOut])
async def list_fields(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await svc.list_fields(db, current_user.org_id)


@router.post("", response_model=CourseFieldOut, status_code=201)
async def create_field(body: CourseFieldCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await svc.create_field(db, current_user.org_id, body)


@router.patch("/{field_id}", response_model=CourseFieldOut)
async def update_field(
    field_id: uuid.UUID, body: CourseFieldUpdate,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    field = await svc.get_field_or_404(db, field_id, current_user.org_id)
    return await svc.update_field(db, field, body)


@router.delete("/{field_id}", status_code=204)
async def delete_field(field_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    field = await svc.get_field_or_404(db, field_id, current_user.org_id)
    await svc.delete_field(db, field)
