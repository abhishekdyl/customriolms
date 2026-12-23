"""Add coupon_id/discount_amount to org_payments + course_enrolment_payments

org_payments is a SHARED table (see app.core.tenancy.SHARED_TABLES) —
plain op.add_column, no loop, same as e5f1b7a2c903/d3e8a06c9f21's own
reasoning for orgs/users.

course_enrolment_payments is PER-TENANT (same as courses/
course_coupons themselves) — per app/core/multi_schema.py's own
docstring, looped into public first, then every already-provisioned
tenant schema, same pattern b4f9d1c6e832 uses (and whose own docstring
explains exactly what silently breaks if this loop is skipped for a
per-tenant table).

Revision ID: a1d4f7b2e895
Revises: f3b8d1a9c6e2
Create Date: 2026-12-23

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import text
from sqlalchemy.dialects import postgresql

from app.core.multi_schema import run_in_tenant_schemas

revision = "a1d4f7b2e895"
down_revision = "f3b8d1a9c6e2"
branch_labels = None
depends_on = None

_ADD_SQL = (
    "ALTER TABLE course_enrolment_payments "
    "ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES course_coupons(id), "
    "ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0"
)
_DROP_SQL = (
    "ALTER TABLE course_enrolment_payments "
    "DROP COLUMN IF EXISTS discount_amount, "
    "DROP COLUMN IF EXISTS coupon_id"
)


def upgrade() -> None:
    connection = op.get_bind()

    # ---- shared ----
    op.add_column("org_payments", sa.Column("coupon_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("coupons.id"), nullable=True))
    op.add_column("org_payments", sa.Column("discount_amount", sa.Integer(), nullable=False, server_default="0"))

    # ---- per-tenant: public first, then every already-provisioned org's own schema ----
    connection.execute(text(_ADD_SQL))
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_ADD_SQL)))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_DROP_SQL)))
    connection.execute(text(_DROP_SQL))

    op.drop_column("org_payments", "discount_amount")
    op.drop_column("org_payments", "coupon_id")
