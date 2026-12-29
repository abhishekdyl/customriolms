import uuid
from datetime import datetime

from sqlalchemy import Select, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog
from app.models.user import User

#: Allowed page sizes for the Audit Log page's rows-per-page picker.
#: A request for anything else silently falls back to the default (10).
AUDIT_LOG_PAGE_SIZES = (10, 50, 100, 500)

#: Hard cap on an unpaginated export — large enough for any real org's
#: "export what I'm looking at" use, small enough to not build an
#: unbounded in-memory CSV if a filter is left too wide.
AUDIT_LOG_EXPORT_LIMIT = 10_000


async def record(
    db: AsyncSession, *, org_id: uuid.UUID, actor: User, action: str, entity_type: str,
    entity_id: uuid.UUID | None = None, entity_label: str = "", detail: str = "",
    course_id: uuid.UUID | None = None,
) -> None:
    """Writes one audit-trail row. Call this AFTER the action's own
    db.commit() has already succeeded — an audit entry for something that
    didn't actually happen (because the real write rolled back) would be
    worse than no entry at all. Commits on its own, same as
    notification_service.log_email, so a logging failure never unwinds
    the action it's describing.

    actor_name/entity_label are snapshotted here, not read back from a
    live join later — see AuditLog's docstring for why.

    course_id: pass this on every course.* and module.* row (see
    AuditLog.course_id's docstring) so list_course_activity can find it.
    Omit for actions that aren't under a course (user.*, etc.)."""
    db.add(AuditLog(
        org_id=org_id, actor_id=actor.id, actor_name=actor.full_name,
        action=action, entity_type=entity_type, entity_id=entity_id,
        entity_label=entity_label[:300], detail=detail, course_id=course_id,
    ))
    await db.commit()


def _filtered_stmt(
    org_id: uuid.UUID, *, action_prefix: str | None, search: str | None,
    date_from: datetime | None, date_to: datetime | None,
) -> Select:
    """Shared WHERE-building for the paginated list and the export dump,
    so the two can never drift out of sync with each other."""
    stmt = select(AuditLog).where(AuditLog.org_id == org_id)
    if action_prefix:
        stmt = stmt.where(AuditLog.action.like(f"{action_prefix}%"))
    if search:
        like = f"%{search}%"
        stmt = stmt.where(or_(
            AuditLog.actor_name.ilike(like),
            AuditLog.entity_label.ilike(like),
            AuditLog.detail.ilike(like),
        ))
    if date_from is not None:
        stmt = stmt.where(AuditLog.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(AuditLog.created_at <= date_to)
    return stmt


async def list_audit_log_page(
    db: AsyncSession, org_id: uuid.UUID, *, page: int = 1, page_size: int = 10,
    action_prefix: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
) -> tuple[list[AuditLog], int]:
    """Newest first, one page at a time — backs the Audit Log page's table
    + its Search/What/From/To filters + its rows-per-page picker.
    Returns (this page's rows, total matching count) so the caller can do
    page-count math without a second round trip."""
    if page_size not in AUDIT_LOG_PAGE_SIZES:
        page_size = AUDIT_LOG_PAGE_SIZES[0]
    base = _filtered_stmt(org_id, action_prefix=action_prefix, search=search, date_from=date_from, date_to=date_to)
    total = (await db.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
    rows = (await db.execute(
        base.order_by(AuditLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )).scalars().all()
    return list(rows), total


async def list_audit_log_for_export(
    db: AsyncSession, org_id: uuid.UUID, *, action_prefix: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
) -> list[AuditLog]:
    """Same filters as list_audit_log_page, but unpaginated (capped at
    AUDIT_LOG_EXPORT_LIMIT) — backs the "Download Excel" button, which
    exports everything the current filters match, not just the page
    currently on screen."""
    stmt = _filtered_stmt(org_id, action_prefix=action_prefix, search=search, date_from=date_from, date_to=date_to)
    rows = (await db.execute(stmt.order_by(AuditLog.created_at.desc()).limit(AUDIT_LOG_EXPORT_LIMIT))).scalars().all()
    return list(rows)


async def bulk_delete(db: AsyncSession, org_id: uuid.UUID, ids: list[uuid.UUID]) -> int:
    """Permanently removes the given audit-log rows (org-scoped so one
    org can never delete another's). This is a deliberate exception to
    this table's usual "nothing here can be edited or deleted" rule,
    gated behind its own audit_log.delete capability — most orgs should
    leave this to Org Admins only."""
    result = await db.execute(delete(AuditLog).where(AuditLog.org_id == org_id, AuditLog.id.in_(ids)))
    await db.commit()
    return result.rowcount or 0


async def list_course_activity(db: AsyncSession, org_id: uuid.UUID, course_id: uuid.UUID, limit: int = 200) -> list[AuditLog]:
    """Newest first — one course's full change history: edits to the
    course itself plus every module under it (content, files, quiz
    questions, restrictions), in one feed. Backs the course page's
    Activity tab. See AuditLog.course_id's docstring for how rows get
    tagged with this."""
    stmt = select(AuditLog).where(AuditLog.org_id == org_id, AuditLog.course_id == course_id)
    rows = (await db.execute(stmt.order_by(AuditLog.created_at.desc()).limit(limit))).scalars().all()
    return list(rows)
