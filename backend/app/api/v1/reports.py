import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.report import ReportsOut
from app.services import report_service

router = APIRouter(
    prefix="/api/v1/reports", tags=["reports"],
    dependencies=[Depends(require_capability("reports.view"))],
)


@router.get("", response_model=ReportsOut)
async def get_reports(
    days: int = Query(default=14, ge=1, le=90, description="How many trailing days the activity trend covers"),
    team_id: uuid.UUID | None = Query(default=None, description="Narrow to one specific team's own report"),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """The Reports & Analytics page in one call — org-wide (or, for a Team
    Lead, every team they manage — by default every team in the org) —
    overview numbers, a per-course performance table, and a short
    activity trend. Pass team_id to pull one specific team's own report
    instead (e.g. a Team Lead managing several teams, picking one)."""
    return await report_service.build_reports(db, current_user, days=days, team_id=team_id)
