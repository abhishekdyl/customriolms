"""
Phase 2 of moving one org onto schema-per-tenant (see the "Schema-per-
Tenant Migration Plan" doc) — copies an ALREADY-PROVISIONED org's
existing rows from the public per-tenant tables into its own schema
(created empty by scripts/provision_tenant_schema.py), verifies the row
counts match, and reports the result. Deliberately does NOT flip
Org.schema_status to READY itself — that's a separate, explicit
--mark-ready flag, so a human reviews the per-table counts this prints
before traffic actually cuts over to the new schema.

The actual copy/verify logic (including the 6-table org-scoping audit
for tables with no org_id column of their own) lives in
app/services/tenant_schema_service.py, shared with the Super Admin
"Create schema" one-click endpoint (orgs.py's provision_org_schema) —
this script is now just a thin CLI wrapper around it.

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

from sqlalchemy import select

from app.core.database import AsyncSessionLocal, engine
from app.core.multi_schema import ensure_all_models_imported
from app.models.org import Org, SchemaProvisionStatus
from app.services.tenant_schema_service import copy_all_tenant_data, dry_run_counts, tenant_tables

# Needed for Base.metadata to know every table and for Org's string-based
# relationships (e.g. "Team") to resolve.
ensure_all_models_imported()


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
        table_count = len(tenant_tables())

        print(f"Org {org_slug!r} (id={org_id}) -> schema {schema_name!r}, {table_count} per-tenant tables.\n")

        if dry_run:
            async with engine.connect() as conn:
                for table_name, source_count in await dry_run_counts(conn, org_id):
                    print(f"  {table_name:35s} would copy {source_count:6d} rows")
            print("\n--dry-run: nothing written.")
            return

        async with engine.begin() as conn:
            results = await copy_all_tenant_data(conn, schema_name, org_id)
            mismatches = [r.table_name for r in results if not r.ok]
            for r in results:
                status = "OK" if r.ok else "MISMATCH"
                print(f"  {r.table_name:35s} source={r.source_count:6d}  target={r.target_count:6d}  {status}")

            if mismatches:
                print(f"\n{len(mismatches)} table(s) mismatched: {mismatches} — rolling back, nothing committed.")
                await conn.rollback()
                return
            # engine.begin() commits automatically on clean exit — explicit
            # for clarity, and because mark_ready's own commit (below, on a
            # different session) must not race a still-open transaction here.

        print(f"\nAll {table_count} tables copied and verified for {org_slug!r}.")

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
