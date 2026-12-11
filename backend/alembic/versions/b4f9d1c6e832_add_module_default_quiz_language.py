"""add module default_quiz_language

Revision ID: b4f9d1c6e832
Revises: a7c2e94f1b36
Create Date: 2026-12-11 00:00:00.000000

modules is a per-tenant table (see app/core/multi_schema.py's docstring:
"Every migration written from this point on that changes a per-tenant
table must loop over every existing tenant schema itself ... using
run_in_tenant_schemas"). The first version of this migration missed that
and only added the column to public.modules — fine for an org still on
the shared/public path, but it left every already-provisioned tenant
schema's own modules table (e.g. org_test2, or any org cut over on a
deployed environment) without the column, so GET /api/v1/courses there
failed with asyncpg.exceptions.UndefinedColumnError the moment it tried
to select it. Fixed by also looping over every tenant schema.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "b4f9d1c6e832"
down_revision = "a7c2e94f1b36"
branch_labels = None
depends_on = None

# Raw SQL with IF [NOT] EXISTS rather than op.add_column/op.drop_column —
# deliberately idempotent (same convention as other migrations in this
# repo touching enums, e.g. "ADD VALUE IF NOT EXISTS"). This specific
# migration shipped once already without the run_in_tenant_schemas loop
# below (see the module docstring), so by the time this version runs
# anywhere, public.modules may already have the column while a given
# tenant schema's own modules copy doesn't yet — IF [NOT] EXISTS means
# upgrade()/downgrade() can be re-run safely from that mixed state
# instead of erroring on the half that's already done.
_ADD_SQL = "ALTER TABLE modules ADD COLUMN IF NOT EXISTS default_quiz_language VARCHAR(5)"
_DROP_SQL = "ALTER TABLE modules DROP COLUMN IF EXISTS default_quiz_language"


def upgrade() -> None:
    connection = op.get_bind()
    # public.modules first (the shared/default path every org starts on,
    # and still what a not-yet-provisioned org's modules live in).
    connection.execute(text(_ADD_SQL))
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_ADD_SQL)))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_DROP_SQL)))
    connection.execute(text(_DROP_SQL))
