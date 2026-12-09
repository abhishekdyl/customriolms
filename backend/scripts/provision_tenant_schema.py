"""
Phase 1 of moving one org onto schema-per-tenant (see the "Schema-per-
Tenant Migration Plan" doc). This script does the SAFE, non-destructive
half only: it creates the org's own Postgres schema and every per-tenant
table inside it (empty), and stamps that schema's alembic_version at the
current migration head — it does NOT touch any existing data in public,
and does NOT flip Org.schema_status to READY. Running it twice on the
same org is a no-op the second time (checked via schema_status).

The actual schema/table-creation logic lives in
app/services/tenant_schema_service.py, shared with the Super Admin
"Create schema" one-click endpoint (orgs.py's provision_org_schema) —
this script is now just a thin CLI wrapper around it, so there's one
place that logic can drift, not two.

What's deliberately NOT here: copying this org's existing rows from the
public tables into its new schema — see scripts/migrate_tenant_data.py.

Usage (run from the backend/ folder, with the venv active):
    python scripts/provision_tenant_schema.py --org-slug test2
    python scripts/provision_tenant_schema.py --org-slug test2 --dry-run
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
from app.services.tenant_schema_service import create_schema_and_tables, schema_name_for_slug

# Every model module must be imported before Org's string-based
# relationships (e.g. "Team") can resolve for the select(Org) query below.
ensure_all_models_imported()


async def provision(org_slug: str, dry_run: bool) -> None:
    async with AsyncSessionLocal() as db:
        org = (await db.execute(select(Org).where(Org.slug == org_slug))).scalar_one_or_none()
        if org is None:
            print(f"No org with slug {org_slug!r} — nothing to do.")
            return

        if org.schema_status != SchemaProvisionStatus.PENDING:
            print(f"Org {org_slug!r} is already {org.schema_status.value} (schema_name={org.schema_name!r}) — nothing to do.")
            return

        schema_name = schema_name_for_slug(org.slug)
        print(f"Org {org_slug!r} -> schema {schema_name!r}")

        if dry_run:
            print("--dry-run: not creating anything.")
            return

        async with engine.begin() as conn:
            head = await create_schema_and_tables(conn, schema_name)

        org.schema_name = schema_name
        # Deliberately NOT SchemaProvisionStatus.READY yet — see module
        # docstring. scripts/migrate_tenant_data.py flips this once this
        # org's existing data has actually been copied over and verified.
        await db.commit()
        print(f"Schema {schema_name!r} created with every per-tenant table (empty) and stamped at {head}.")
        print("Next: copy this org's existing rows over, verify, then set schema_status = READY "
              "(python scripts/migrate_tenant_data.py --org-slug ... --mark-ready).")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--org-slug", required=True, help="Slug of the org to provision a tenant schema for (e.g. test2)")
    parser.add_argument("--dry-run", action="store_true", help="Print what would happen without creating anything")
    args = parser.parse_args()
    asyncio.run(provision(args.org_slug, args.dry_run))


if __name__ == "__main__":
    main()
