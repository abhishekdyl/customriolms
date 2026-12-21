"""Permanently wipes every row belonging to an org, for the
Org-Admin-requests / Super-Admin-approves deletion workflow (see
Org.deletion_requested_at's docstring in app/models/org.py and the
/orgs/me/finalize-deletion + /orgs/{id}/urgent-delete endpoints).

This is deliberately NOT a hand-curated list of "delete from table X,
then Y, then Z" — this codebase has 30+ tables that trace back to an org
(some directly via org_id, most transitively via course_id/user_id/
team_id/...), and a hand-written list silently goes stale the day
someone adds a new org-scoped table and forgets to update it here. So
instead this walks the real foreign-key graph declared on the
SQLAlchemy models (Base.metadata) to work out, generically, every row
that is reachable from the org being deleted, then deletes bottom-up.

Two-phase approach:
  1. Discovery: breadth-first over every table with a single-column
     primary key, repeatedly asking "which rows have a FK pointing at a
     table already in scope" until nothing new turns up. This builds
     `scope[table_name] = {ids...}` for every reachable table, so a
     chain like course -> module -> module_quiz_question is followed
     however deep it goes, and a self-referential table (a category
     tree, a team hierarchy) is fully walked across however many levels
     exist, not just one hop.
  2. Deletion: for every table with at least one FK column pointing
     into that scope (this also covers tables with a composite/no
     single-column primary key, like team_memberships, which discovery
     can't track as a "parent" for further propagation but which still
     need their own rows deleted), issue one DELETE per table inside a
     savepoint. A table that fails on a FK violation (because some
     other not-yet-deleted table still references it) is simply retried
     on the next pass — this self-corrects the deletion order instead
     of requiring it to be worked out by hand, and converges in at most
     len(tables) passes for an acyclic-enough schema.

Known limitation: this deletes database rows only. It does not walk
FileRecord rows to garbage-collect their underlying bytes in object
storage/disk (storage_service's own content-hash dedup means a blob may
still be referenced by another org's row anyway) — a separate storage
GC pass, if desired, is out of scope here.
"""
import uuid

from sqlalchemy import select, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import Base
# Same import list alembic/env.py uses to fully populate Base.metadata —
# every model module in this codebase that actually defines a table.
from app.models import (  # noqa: F401
    org, team, team_membership, user, category, course, module, skill, badge,
    certificate, platform_settings, notification, module_progress, quiz_attempt,
    activity, question_bank, attempt_override, watch_progress, scorm_progress,
    audit_log, course_due_override, course_group, course_suspension, custom_role, org_payment,
    point_rule, point_level, course_enrolment_payment, course_announcement,
    support_ticket, org_request_stat, app_activity_day, file, live_class,
    course_rating, landing_page, referral_award,
)


async def cascade_delete_org(db: AsyncSession, org_id: uuid.UUID) -> None:
    metadata = Base.metadata
    orgs_table = metadata.tables["orgs"]

    # --- Phase 1: discover every reachable row, for tables we can track
    # (single-column primary key) so deeper tables can chain off them.
    scope: dict[str, set] = {"orgs": {org_id}}
    changed = True
    while changed:
        changed = False
        for table in metadata.tables.values():
            if not table.foreign_keys:
                continue
            pk_cols = list(table.primary_key.columns)
            if len(pk_cols) != 1:
                continue  # composite/no PK — handled directly in phase 2
            single_pk = pk_cols[0]
            conditions = [
                fk.parent.in_(scope[fk.column.table.name])
                for fk in table.foreign_keys
                if scope.get(fk.column.table.name)
            ]
            if not conditions:
                continue
            result = await db.execute(select(single_pk).where(or_(*conditions)))
            ids = {row[0] for row in result.all()}
            existing = scope.get(table.name, set())
            new_ids = ids - existing
            if new_ids:
                scope[table.name] = existing | new_ids
                changed = True

    # --- Phase 2: delete everything in scope, retrying tables that hit a
    # FK violation because some other table reachable from the org still
    # references their rows.
    pending = []
    for table in metadata.tables.values():
        if table.name == "orgs" or not table.foreign_keys:
            continue
        conditions = [
            fk.parent.in_(scope[fk.column.table.name])
            for fk in table.foreign_keys
            if scope.get(fk.column.table.name)
        ]
        if conditions:
            pending.append((table, or_(*conditions)))

    max_passes = len(pending) + 2
    for _ in range(max_passes):
        if not pending:
            break
        still_pending = []
        progressed = False
        for table, where_clause in pending:
            try:
                async with db.begin_nested():
                    await db.execute(table.delete().where(where_clause))
                progressed = True
            except IntegrityError:
                still_pending.append((table, where_clause))
        pending = still_pending
        if not progressed and pending:
            break

    if pending:
        stuck = ", ".join(t.name for t, _ in pending)
        raise RuntimeError(
            f"cascade_delete_org: could not delete rows in table(s) {stuck} for org {org_id} "
            "— a foreign-key cycle or an un-modelled dependency is blocking deletion."
        )

    await db.execute(orgs_table.delete().where(orgs_table.c.id == org_id))
