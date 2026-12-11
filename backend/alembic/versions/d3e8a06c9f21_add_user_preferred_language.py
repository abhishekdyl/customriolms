"""add user preferred_language

Revision ID: d3e8a06c9f21
Revises: c2a7e95f3d14
Create Date: 2026-12-11 00:00:00.000001

`users` is a shared/platform table, not per-tenant (see
app/core/tenancy.py's SHARED_TABLES and its docstring on why — login,
password reset, and accept-invite all look a user up globally, with no
org in the request), so like the previous migration this needs no
run_in_tenant_schemas loop: it only ever lives in public.users.
"""
from alembic import op
import sqlalchemy as sa

revision = "d3e8a06c9f21"
down_revision = "c2a7e95f3d14"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("preferred_language", sa.String(length=5), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "preferred_language")
