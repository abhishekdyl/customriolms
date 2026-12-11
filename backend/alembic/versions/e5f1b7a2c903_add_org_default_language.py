"""add org default_language

Revision ID: e5f1b7a2c903
Revises: d3e8a06c9f21
Create Date: 2026-12-11 00:00:00.000002

`orgs` is a shared/platform table, not per-tenant (see
app/core/multi_schema.py's docstring), so like the two previous
`orgs`/`users` column-add migrations this needs no run_in_tenant_schemas
loop: it only ever lives in public.orgs.
"""
from alembic import op
import sqlalchemy as sa

revision = "e5f1b7a2c903"
down_revision = "d3e8a06c9f21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orgs", sa.Column("default_language", sa.String(length=5), nullable=True))


def downgrade() -> None:
    op.drop_column("orgs", "default_language")
