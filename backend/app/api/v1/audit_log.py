from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.audit_log import (
    AuditLogBulkDeleteRequest,
    AuditLogBulkDeleteResponse,
    AuditLogOut,
    AuditLogPage,
)
from app.services import audit_log_service

router = APIRouter(
    prefix="/api/v1/audit-log", tags=["audit-log"],
    dependencies=[Depends(require_capability("audit_log.view"))],
)


@router.get("", response_model=AuditLogPage)
async def get_audit_log(
    action: str | None = Query(default=None, description='Narrow to one action family, e.g. "course" or "user"'),
    search: str | None = Query(default=None, description="Matches actor name, entity name, or detail text"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10),
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """"Kisne kya badla, kab" — who changed a course, graded an attempt, or
    edited a user's role, newest first. Org Admin only, scoped to this org."""
    prefix = f"{action}." if action else None
    rows, total = await audit_log_service.list_audit_log_page(
        db, user.org_id, page=page, page_size=page_size, action_prefix=prefix,
        search=search, date_from=date_from, date_to=date_to,
    )
    return AuditLogPage(items=rows, total=total, page=page, page_size=page_size if page_size in audit_log_service.AUDIT_LOG_PAGE_SIZES else audit_log_service.AUDIT_LOG_PAGE_SIZES[0])


@router.get("/export", response_model=list[AuditLogOut])
async def export_audit_log(
    action: str | None = Query(default=None),
    search: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """Everything the current Search/What/From/To filters match (capped at
    AUDIT_LOG_EXPORT_LIMIT), unpaginated — the frontend turns this into
    the "Download Excel" file."""
    prefix = f"{action}." if action else None
    return await audit_log_service.list_audit_log_for_export(
        db, user.org_id, action_prefix=prefix, search=search, date_from=date_from, date_to=date_to,
    )


@router.post(
    "/bulk-delete", response_model=AuditLogBulkDeleteResponse,
    dependencies=[Depends(require_capability("audit_log.delete"))],
)
async def bulk_delete_audit_log(
    body: AuditLogBulkDeleteRequest,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """Permanently deletes the selected rows (checkbox-select on the Audit
    Log page). Gated behind its own audit_log.delete capability, separate
    from audit_log.view, since this breaks the log's usual immutability."""
    deleted_count = await audit_log_service.bulk_delete(db, user.org_id, body.ids)
    return AuditLogBulkDeleteResponse(deleted_count=deleted_count)
