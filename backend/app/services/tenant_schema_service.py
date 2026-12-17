"""Shared logic behind BOTH the Super Admin's one-click "Create schema"
action (app/api/v1/orgs.py's provision_org_schema) and the two original
CLI scripts (scripts/provision_tenant_schema.py,
scripts/migrate_tenant_data.py) — those scripts are now thin wrappers
around the same functions this module exposes, so there's exactly one
place that knows how to provision a tenant schema and copy an org's data
into it, not two copies that can silently drift apart.

See the "Schema-per-Tenant Migration Plan" doc for the full design and
app/core/tenancy.py for SHARED_TABLES / is_shared_table.
"""
from __future__ import annotations

import dataclasses
from pathlib import Path

from alembic.config import Config as AlembicConfig
from alembic.script import ScriptDirectory
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import Base, engine
from app.core.multi_schema import create_tenant_schema_tables, ensure_all_models_imported
from app.core.tenancy import is_shared_table
from app.models.org import Org, OrgStatus, SchemaProvisionStatus

# backend/ — two parents up from this file (app/services/thisfile.py).
_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent


def schema_name_for_slug(slug: str) -> str:
    """Keeps every org's schema name predictable/grep-able (org_acme,
    org_test2, ...) instead of something derived from the org's own
    (mutable) id. slug is already validated elsewhere (lowercase,
    URL-safe) at org creation/rename — this just also swaps '-' for '_'
    since '_' reads more naturally as a schema name."""
    return f"org_{slug.replace('-', '_')}"


def current_alembic_head() -> str:
    """The migration revision id every freshly-provisioned tenant schema
    gets stamped at — i.e. "this schema already has today's table
    shapes, nothing more to apply." Reads alembic.ini the same way
    `alembic upgrade head` would, so this never drifts from whatever the
    real head is at the moment this runs."""
    cfg = AlembicConfig(str(_BACKEND_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(_BACKEND_ROOT / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    if len(heads) != 1:
        raise RuntimeError(f"Expected exactly one Alembic head, found {heads!r} — resolve the branch before provisioning.")
    return heads[0]


async def create_schema_and_tables(conn: AsyncConnection, schema_name: str) -> str:
    """Phase 1: creates the Postgres schema + every per-tenant table
    inside it (empty, snapshotted straight from today's model
    definitions — see app/core/multi_schema.py for why, and for the
    checkfirst/enum-duplication bugs this works around), then stamps
    that schema's own alembic_version at the current head. Does NOT
    touch any existing data in public, and does NOT touch
    Org.schema_name/schema_status — the caller's job, since it differs
    between the CLI script (commits right after) and the API endpoint
    (keeps going into phase 2 first). Returns the head revision stamped.
    """
    ensure_all_models_imported()
    head = current_alembic_head()
    await conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema_name}"'))
    await conn.run_sync(lambda sync_conn: create_tenant_schema_tables(sync_conn, schema_name))
    # version_num is alembic's own column name for its one-row version
    # table — created here by hand (rather than via the alembic command
    # line, which expects one process per invocation) since this
    # schema's table shape was just snapshotted directly from current
    # models, not by replaying history up to `head` — stamping says
    # "treat it as if it had been."
    await conn.execute(text(f'CREATE TABLE IF NOT EXISTS "{schema_name}".alembic_version (version_num VARCHAR(32) NOT NULL)'))
    await conn.execute(text(f'DELETE FROM "{schema_name}".alembic_version'))
    await conn.execute(text(f'INSERT INTO "{schema_name}".alembic_version (version_num) VALUES (:head)'), {"head": head})
    return head


# The 6 per-tenant tables with no org_id column of their own — each is
# only reachable by joining back to whichever ancestor table actually
# carries org_id. See migrate_tenant_data.py's original module docstring
# (still the fuller write-up) for why a blind "WHERE org_id = :org_id"
# copy isn't safe for these. table_alias is always the table's own first
# letter(s); kept short since it's only used inside these query strings.
TABLE_SCOPING: dict[str, tuple[str, str]] = {
    "activity_days": (
        'public.activity_days ad JOIN public.users u ON ad.user_id = u.id',
        'u.org_id = :org_id',
    ),
    "modules": (
        'public.modules m JOIN public.courses c ON m.course_id = c.id',
        'c.org_id = :org_id',
    ),
    "module_quiz_questions": (
        'public.module_quiz_questions q JOIN public.modules m ON q.module_id = m.id '
        'JOIN public.courses c ON m.course_id = c.id',
        'c.org_id = :org_id',
    ),
    "bank_questions": (
        'public.bank_questions bq JOIN public.question_banks qb ON bq.bank_id = qb.id',
        'qb.org_id = :org_id',
    ),
    "team_memberships": (
        'public.team_memberships tm JOIN public.teams t ON tm.team_id = t.id',
        't.org_id = :org_id',
    ),
    "user_info_data": (
        'public.user_info_data uid JOIN public.users u ON uid.user_id = u.id',
        'u.org_id = :org_id',
    ),
}
_ALIASES = {"activity_days": "ad", "modules": "m", "module_quiz_questions": "q", "bank_questions": "bq", "team_memberships": "tm", "user_info_data": "uid"}


async def count_source_rows(conn: AsyncConnection, table_name: str, org_id) -> int:
    if table_name in TABLE_SCOPING:
        from_clause, where_clause = TABLE_SCOPING[table_name]
        result = await conn.execute(text(f"SELECT COUNT(*) FROM {from_clause} WHERE {where_clause}"), {"org_id": org_id})
    else:
        result = await conn.execute(text(f'SELECT COUNT(*) FROM public."{table_name}" WHERE org_id = :org_id'), {"org_id": org_id})
    return result.scalar_one()


async def copy_table(conn: AsyncConnection, schema_name: str, table, org_id) -> None:
    # Explicit column list on BOTH sides — not "SELECT *" — because
    # public.<table> was built up over many incremental migrations (ADD
    # COLUMN, in whatever order each migration happened to add them),
    # while "{schema_name}".<table> was just CREATEd fresh straight from
    # today's model class. Both tables end up with the same column SET
    # but not necessarily the same physical column ORDER, and a
    # positional INSERT...SELECT * trusts that order to match (it
    # didn't, once, on audit_logs — found exactly this way on real
    # data). Column names are the one thing guaranteed to mean the same
    # thing on both sides.
    table_name = table.name
    columns = [c.name for c in table.columns]
    column_list = ", ".join(f'"{c}"' for c in columns)
    if table_name in TABLE_SCOPING:
        from_clause, where_clause = TABLE_SCOPING[table_name]
        alias = _ALIASES[table_name]
        select_list = ", ".join(f'{alias}."{c}"' for c in columns)
        await conn.execute(
            text(f'INSERT INTO "{schema_name}"."{table_name}" ({column_list}) '
                 f'SELECT {select_list} FROM {from_clause} WHERE {where_clause} ON CONFLICT DO NOTHING'),
            {"org_id": org_id},
        )
    else:
        await conn.execute(
            text(f'INSERT INTO "{schema_name}"."{table_name}" ({column_list}) '
                 f'SELECT {column_list} FROM public."{table_name}" WHERE org_id = :org_id ON CONFLICT DO NOTHING'),
            {"org_id": org_id},
        )


async def count_target_rows(conn: AsyncConnection, schema_name: str, table_name: str) -> int:
    result = await conn.execute(text(f'SELECT COUNT(*) FROM "{schema_name}"."{table_name}"'))
    return result.scalar_one()


def tenant_tables() -> list:
    """Every per-tenant table, in SQLAlchemy's own FK-topological order
    (Base.metadata.sorted_tables) — not a hand-written list, so e.g.
    courses are always inserted before modules (which have a course_id
    FK) without anyone having to track that by hand as new per-tenant
    tables are added."""
    ensure_all_models_imported()
    return [t for t in Base.metadata.sorted_tables if not is_shared_table(t.name)]


@dataclasses.dataclass
class TableCopyResult:
    table_name: str
    source_count: int
    target_count: int

    @property
    def ok(self) -> bool:
        return self.source_count == self.target_count


async def copy_all_tenant_data(conn: AsyncConnection, schema_name: str, org_id) -> list[TableCopyResult]:
    """Phase 2: copies + verifies every per-tenant table, in FK order,
    for one org — must run inside the CALLER's own transaction (pass a
    connection from engine.begin(), not engine.connect()), since the
    whole point is that a mismatch on any ONE table should roll back
    EVERYTHING this copied so far, not leave a half-migrated schema
    behind. Does NOT roll back or commit itself, and does NOT touch
    Org.schema_status — purely reports counts; it's the caller's job to
    inspect `.ok` on every result and decide whether to roll back,
    and separately whether to flip schema_status to READY."""
    results: list[TableCopyResult] = []
    for table in tenant_tables():
        source_count = await count_source_rows(conn, table.name, org_id)
        await copy_table(conn, schema_name, table, org_id)
        target_count = await count_target_rows(conn, schema_name, table.name)
        results.append(TableCopyResult(table.name, source_count, target_count))
    return results


async def dry_run_counts(conn: AsyncConnection, org_id) -> list[tuple[str, int]]:
    """Read-only preview of phase 2 — how many rows WOULD be copied for
    each per-tenant table, without writing anything. Used by
    migrate_tenant_data.py --dry-run."""
    return [(table.name, await count_source_rows(conn, table.name, org_id)) for table in tenant_tables()]


@dataclasses.dataclass
class SchemaProvisionOutcome:
    ok: bool
    table_results: list[TableCopyResult]
    error: str | None = None


async def provision_org_schema(db: AsyncSession, org: Org) -> SchemaProvisionOutcome:
    """The Super Admin's one-click "Create schema" action (orgs.py's
    provision_org_schema endpoint) — runs BOTH phases (schema+tables,
    then data copy+verify) for one org in a single call, putting it into
    maintenance (OrgStatus.SUSPENDED, suspension_reason=
    "schema_provisioning") for however long that takes so no request can
    land on a half-built schema, and restoring its EXACT prior
    status/suspension_reason afterward — on success AND on failure
    alike (see Org.schema_provisioning_prior_status's docstring).

    Raises ValueError (caller turns this into an HTTP 400) if
    org.schema_status is READY (already done) or PROVISIONING (another
    run is already in flight) — PENDING and FAILED are the only two
    states this will act on, FAILED being an explicit retry.

    On any failure (an exception from either phase, or a row-count
    mismatch in phase 2) schema_status ends at FAILED, not stuck at
    PROVISIONING, and the org's original status is restored. Nothing in
    `public` is ever touched by either phase, so every failure is safe
    to retry — including via this same function, which (since a FAILED
    org's schema may already exist, empty, from a previous attempt's
    phase 1) drops and recreates it first rather than erroring on
    "relation already exists".
    """
    if org.schema_status not in (SchemaProvisionStatus.PENDING, SchemaProvisionStatus.FAILED):
        raise ValueError(f"Org is already {org.schema_status.value} — nothing to do.")

    # Enter maintenance: remember exactly what to restore, then suspend.
    org.schema_provisioning_prior_status = org.status
    org.schema_provisioning_prior_suspension_reason = org.suspension_reason
    org.schema_status = SchemaProvisionStatus.PROVISIONING
    org.status = OrgStatus.SUSPENDED
    org.suspension_reason = "schema_provisioning"
    await db.commit()

    async def _restore(final_status: SchemaProvisionStatus) -> None:
        org.schema_status = final_status
        org.status = org.schema_provisioning_prior_status
        org.suspension_reason = org.schema_provisioning_prior_suspension_reason
        org.schema_provisioning_prior_status = None
        org.schema_provisioning_prior_suspension_reason = None
        await db.commit()

    schema_name = schema_name_for_slug(org.slug)
    try:
        async with engine.begin() as conn:
            if org.schema_name:
                # A previous attempt's phase 1 already created this
                # schema (empty — phase 2 either never ran or rolled
                # back on mismatch, so it can't hold real tenant rows).
                # Drop it before recreating so create_tenant_schema_tables'
                # checkfirst=False (see app/core/multi_schema.py for why
                # that's required) doesn't hit "relation already exists".
                await conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'))
            await create_schema_and_tables(conn, schema_name)
        org.schema_name = schema_name
        await db.commit()

        async with engine.begin() as conn:
            results = await copy_all_tenant_data(conn, schema_name, org.id)
            mismatches = [r for r in results if not r.ok]
            if mismatches:
                await conn.rollback()
                await _restore(SchemaProvisionStatus.FAILED)
                return SchemaProvisionOutcome(
                    ok=False, table_results=results,
                    error=f"{len(mismatches)} table(s) had mismatched row counts after copy "
                          f"({', '.join(r.table_name for r in mismatches)}) — nothing committed, safe to retry.",
                )
    except Exception as exc:  # noqa: BLE001 - surfaced to the Super Admin UI as-is, then logged by FastAPI's own handler
        await _restore(SchemaProvisionStatus.FAILED)
        return SchemaProvisionOutcome(ok=False, table_results=[], error=str(exc))

    await _restore(SchemaProvisionStatus.READY)
    return SchemaProvisionOutcome(ok=True, table_results=results)


async def drop_tenant_schema(schema_name: str) -> None:
    """Permanently drops one org's own Postgres schema and everything in
    it (every per-tenant table and row — courses, teams, gradebook,
    badges, module progress, the works), via CASCADE so any FK a
    per-tenant table holds to another per-tenant table in the SAME
    schema doesn't block the drop.

    Only ever called from the org-deletion flow (app/api/v1/orgs.py's
    urgent_delete_org), AFTER org_deletion_service.cascade_delete_org has
    already committed — that call wipes every row this org has in
    SHARED tables (users, certificates, support tickets, ...); it has no
    way to reach this org's own schema (those tables aren't declared
    with an explicit `schema=`, they're reached purely via
    search_path — see app/core/tenancy.py), which is exactly why this
    second, separate step exists. Uses its own connection/transaction
    (DDL, not something to run on the request's ORM session) — same
    pattern provision_org_schema's own retry-from-scratch path above
    uses for the identical DROP SCHEMA.

    Deliberately takes a schema_name string, not an Org — by the time
    this runs, the Org row is already gone (cascade_delete_org deleted
    it), so there's no ORM object left to read schema_name off; the
    caller must capture it beforehand."""
    async with engine.begin() as conn:
        await conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'))
