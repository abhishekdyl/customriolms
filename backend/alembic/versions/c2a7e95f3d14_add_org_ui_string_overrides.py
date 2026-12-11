"""add org ui_string_overrides

Revision ID: c2a7e95f3d14
Revises: b4f9d1c6e832
Create Date: 2026-12-11 00:00:00.000000

orgs is a shared/platform table (not per-tenant — see
app/core/multi_schema.py's docstring), so unlike the previous migration
this one needs no run_in_tenant_schemas loop: it only ever lives in
public.orgs.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "c2a7e95f3d14"
down_revision = "b4f9d1c6e832"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "orgs",
        sa.Column("ui_string_overrides", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
    )


def downgrade() -> None:
    op.drop_column("orgs", "ui_string_overrides")
