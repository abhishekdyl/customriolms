"""
Phase 1 of moving one org onto schema-per-tenant (see the "Schema-per-
Tenant Migration Plan" doc). This script does the SAFE, non-destructive
half only: it creates the org's own Postgres schema and every per-tenant
table inside it (empty), and stamps that schema's alembic_version at the
current migration head — it does NOT touch any existing data in public,
and does NOT flip Org.schema_status to READY. Running it twice on the
same org is a no-op the second time (checked via schema_status).

What's deliberately NOT here yet: copying this org's existing rows from
the public tables into its new schema. That needs a table-by-table audit
first — not every per-tenant table has its own org_id column (some are
scoped only through a parent, e.g. a question bank's own questions), so
a blind "WHERE org_id = :org_id" copy would silently miss or wrongly
include rows for some of them. Doing that without checking, for an org
w/ real production data, risks exactly the kind of data loss the whole
point of this phased rollout is to avoid — so it's the deliberate next
step, not something to guess at here.

Usage (run from the backend/ folder, with the venv active):
    python scripts/provision_tenant_schema.py --org-slug test2
    python scripts/provision_tenant_schema.py --org-slug test2 --dry-run
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from alembic.config import Config as AlembicConfig
from alembic.script import ScriptDirectory
from sqlalchemy import select, text

from app.core.multi_schema import create_tenant_schema_tables, ensure_all_models_imported
from app.core.database import AsyncSessionLocal, engine
from app.models.org import Org, SchemaProvisionStatus

# Every model module must be imported before Org's string-based
# relationships (e.g. "Team") can resolve, AND before
# create_tenant_schema_tables can see every per-tenant table on
# Base.metadata (create_tenant_schema_tables also calls this itself, but
# it's needed here too, earlier, for the select(Org) query below to not
# blow up resolving Org's own relationships first).
ensure_all_models_imported()

# Keeps every org's schema name predictable and grep-able in the
# database (org_test2, org_acme, ...) instead of something derived from
# the org's own (mutable) id. Org.slug is already validated elsewhere
# (lowercase, URL-safe) when an org is created/renamed — this just also
# swaps '-' for '_' since Postgres identifiers can contain either when
# quoted, but '_' reads more naturally as a schema name and avoids any
# ambiguity with hyphen-as-minus in any tooling that doesn't quote it.
def schema_name_for_slug(slug: str) -> str:
    return f"org_{slug.replace('-', '_')}"


def current_alembic_head() -> str:
    """The migration revision id every freshly-provisioned tenant schema
    gets stamped at — i.e. "this schema already has today's table
    shapes, nothing more to apply." Reads alembic.ini the same way
    `alembic upgrade head` would, so this never drifts from whatever the
    real head is at the moment this script runs."""
    cfg = AlembicConfig(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).resolve().parent.parent / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    if len(heads) != 1:
        raise RuntimeError(f"Expected exactly one Alembic head, found {heads!r} — resolve the branch before provisioning.")
    return heads[0]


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
        head = current_alembic_head()
        print(f"Org {org_slug!r} -> schema {schema_name!r}, stamping at head {head}")

        if dry_run:
            print("--dry-run: not creating anything.")
            return

        async with engine.begin() as conn:
            await conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema_name}"'))
            await conn.run_sync(lambda sync_conn: create_tenant_schema_tables(sync_conn, schema_name))
            # version_num is alembic's own column name for its one-row
            # version table — created here by hand (rather than via the
            # alembic command line, which expects one process per
            # invocation) since this schema's table shape was just
            # snapshotted directly from current models, not by replaying
            # history up to `head` — stamping says "treat it as if it had
            # been."
            await conn.execute(text(f'CREATE TABLE IF NOT EXISTS "{schema_name}".alembic_version (version_num VARCHAR(32) NOT NULL)'))
            await conn.execute(text(f'DELETE FROM "{schema_name}".alembic_version'))
            await conn.execute(text(f'INSERT INTO "{schema_name}".alembic_version (version_num) VALUES (:head)'), {"head": head})

        org.schema_name = schema_name
        # Deliberately NOT SchemaProvisionStatus.READY yet — see module
        # docstring. A later script flips this once this org's existing
        # data has actually been copied over and verified.
        await db.commit()
        print(f"Schema {schema_name!r} created with every per-tenant table (empty) and stamped at {head}.")
        print("Next: copy this org's existing rows over, verify, then set schema_status = READY.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--org-slug", required=True, help="Slug of the org to provision a tenant schema for (e.g. test2)")
    parser.add_argument("--dry-run", action="store_true", help="Print what would happen without creating anything")
    args = parser.parse_args()
    asyncio.run(provision(args.org_slug, args.dry_run))


if __name__ == "__main__":
    main()
