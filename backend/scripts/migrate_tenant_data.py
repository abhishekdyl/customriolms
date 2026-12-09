"""
Phase 2 of moving one org onto schema-per-tenant (see the "Schema-per-
Tenant Migration Plan" doc) — copies an ALREADY-PROVISIONED org's
existing rows from the public per-tenant tables into its own schema
(created empty by scripts/provision_tenant_schema.py), verifies the row
counts match, and reports the result. Deliberately does NOT flip
Org.schema_status to READY itself — that's a separate, explicit
--mark-ready flag, so a human reviews the per-table counts this prints
before traffic actually cuts over to the new schema.

Why this isn't a blind "INSERT ... SELECT * WHERE org_id = :org_id" for
every table: 6 per-tenant tables have no org_id column of their own
(see TABLE_SCOPING below) — each is only reachable by joining back to
whichever ancestor table actually carries org_id. Getting one of those
joins wrong would silently copy zero rows (or the wrong org's rows) for
that table while looking like success everywhere else, which is exactly
the kind of mistake that matters on real, currently-running data — so
every table's copy is paired with an independent row-count check against
the same join, and the whole copy runs in ONE transaction: if any
table's counts don't match, nothing commits.

Table order comes from Base.metadata.sorted_tables (SQLAlchemy's own
FK-topological order), not a hand-written list — e.g. this guarantees
courses are inserted before modules, which have a course_id FK, without
anyone having to track that by hand as new per-tenant tables are added.

Usage (run from the backend/ folder, with the venv active):
    python scripts/migrate_tenant_data.py --org-slug test2            # copy + verify, no cutover
    python scripts/migrate_tenant_data.py --org-slug test2 --dry-run  # counts only, no writes
    python scripts/migrate_tenant_data.py --org-slug test2 --mark-ready   # after reviewing the above, cut traffic over
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.database import AsyncSessionLocal, Base, engine
from app.core.multi_schema import ensure_all_models_imported
from app.core.tenancy import is_shared_table
from app.models.org import Org, SchemaProvisionStatus

# Needed for Base.metadata to know every table (see
# app.core.multi_schema.ensure_all_models_imported's own docstring for
# why this isn't a hand-written module list) and for Org's string-based
# relationships (e.g. "Team") to resolve.
ensure_all_models_imported()

# The 6 per-tenant tables with no org_id column of their own (see this
# module's docstring) — each entry is (FROM-clause joining back to an
# org_id-bearing ancestor, WHERE clause). table_alias is always the
# table's own first letter(s); kept short since it's only used inside
# this one query string.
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
# First identifier in each FROM-clause above — i.e. the alias the SELECT
# list ("<alias>.*") and the plain table name (for the public-side count
# query, which doesn't need the join aliasing) both key off.
_ALIASES = {"activity_days": "ad", "modules": "m", "module_quiz_questions": "q", "bank_questions": "bq", "team_memberships": "tm", "user_info_data": "uid"}


async def count_source_rows(conn: AsyncConnection, table_name: str, org_id) -> int:
    if table_name in TABLE_SCOPING:
        from_clause, where_clause = TABLE_SCOPING[table_name]
        # Plain COUNT(*), not COUNT(alias.*) — every join in TABLE_SCOPING
        # is an INNER JOIN, so there's no composite-type-NULL subtlety to
        # worry about and this stays unambiguous across the joined tables.
        result = await conn.execute(text(f"SELECT COUNT(*) FROM {from_clause} WHERE {where_clause}"), {"org_id": org_id})
    else:
        result = await conn.execute(text(f'SELECT COUNT(*) FROM public."{table_name}" WHERE org_id = :org_id'), {"org_id": org_id})
    return result.scalar_one()


async def copy_table(conn: AsyncConnection, schema_name: str, table, org_id) -> None:
    table_name = table.name
    # Explicit column list on BOTH sides — not "SELECT *" / a bare
    # INSERT with no column list. public.<table> was built up over ~70
    # incremental migrations (ADD COLUMN, in whatever order each
    # migration happened to add them), while "{schema_name}".<table> was
    # just CREATEd fresh straight from today's model class — Postgres
    # gives both tables the same COLUMN SET but NOT necessarily the same
    # physical column ORDER, and a positional "INSERT ... SELECT *"
    # trusts that order to match. It doesn't have to, and on audit_logs
    # it didn't (DatatypeMismatchError on a later-added column) — found
    # exactly this way, on real data. Column names are the one thing
    # guaranteed to mean the same thing on both sides, so insert by name.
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


async def migrate(org_slug: str, dry_run: bool, mark_ready: bool) -> None:
    async with AsyncSessionLocal() as db:
        org_obj = (await db.execute(select(Org).where(Org.slug == org_slug))).scalar_one_or_none()
        if org_obj is None:
            print(f"No org with slug {org_slug!r} — nothing to do.")
            return
        if org_obj.schema_name is None:
            print(f"Org {org_slug!r} has no schema yet — run scripts/provision_tenant_schema.py first.")
            return
        if org_obj.schema_status == SchemaProvisionStatus.READY:
            if mark_ready:
                print(f"Org {org_slug!r} is already READY — nothing to do.")
                return
            print(f"Org {org_slug!r} is already READY — re-running the copy would duplicate nothing new "
                  f"(ON CONFLICT DO NOTHING) but also isn't needed. Continuing anyway for a fresh count check.")

        schema_name = org_obj.schema_name
        org_id = org_obj.id
        tenant_tables = [t for t in Base.metadata.sorted_tables if not is_shared_table(t.name)]

        print(f"Org {org_slug!r} (id={org_id}) -> schema {schema_name!r}, {len(tenant_tables)} per-tenant tables.\n")

        mismatches: list[str] = []

        if dry_run:
            async with engine.connect() as conn:
                for table in tenant_tables:
                    source_count = await count_source_rows(conn, table.name, org_id)
                    print(f"  {table.name:35s} would copy {source_count:6d} rows")
            print("\n--dry-run: nothing written.")
            return

        async with engine.begin() as conn:
            for table in tenant_tables:
                source_count = await count_source_rows(conn, table.name, org_id)
                await copy_table(conn, schema_name, table, org_id)
                target_count = await count_target_rows(conn, schema_name, table.name)
                status = "OK" if target_count == source_count else "MISMATCH"
                if status == "MISMATCH":
                    mismatches.append(table.name)
                print(f"  {table.name:35s} source={source_count:6d}  target={target_count:6d}  {status}")

            if mismatches:
                print(f"\n{len(mismatches)} table(s) mismatched: {mismatches} — rolling back, nothing committed.")
                await conn.rollback()
                return
            # engine.begin() commits automatically on clean exit — explicit
            # for clarity, and because mark_ready's own commit (below, on a
            # different session) must not race a still-open transaction here.

        print(f"\nAll {len(tenant_tables)} tables copied and verified for {org_slug!r}.")

        if mark_ready:
            org_obj.schema_status = SchemaProvisionStatus.READY
            await db.commit()
            print(f"Org {org_slug!r} schema_status -> READY. Its requests now route to {schema_name!r}.")
        else:
            print("Not marking READY (pass --mark-ready once you've reviewed the counts above).")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--org-slug", required=True, help="Slug of the org to copy data for (e.g. test2)")
    parser.add_argument("--dry-run", action="store_true", help="Only print what would be copied, write nothing")
    parser.add_argument("--mark-ready", action="store_true", help="After a clean copy+verify, flip schema_status to READY (cuts traffic over)")
    args = parser.parse_args()
    if args.dry_run and args.mark_ready:
        parser.error("--dry-run and --mark-ready can't be used together")
    asyncio.run(migrate(args.org_slug, args.dry_run, args.mark_ready))


if __name__ == "__main__":
    main()
