"""Add coupon/discount tables (org-subscription + course-enrolment)

coupons/coupon_redemptions are SHARED tables (Super Admin manages these
across every org from one screen, same reasoning as orgs/org_payments —
see app.core.tenancy.SHARED_TABLES) — plain op.create_table, no loop.

course_coupons/course_coupon_redemptions are PER-TENANT tables (an Org
Admin's own course-enrolment coupons, same as courses/
course_enrolment_payments themselves). Per app/core/multi_schema.py's
own docstring ("Every migration written from this point on that changes
a per-tenant table must loop over every existing tenant schema itself,
using run_in_tenant_schemas") — created in public first (still the path
a not-yet-provisioned org's tables live in), then replayed into every
already-provisioned tenant schema too, so this doesn't repeat the exact
gap b4f9d1c6e832's own docstring describes (a per-tenant DDL change that
only landed in public and silently never reached org_test2 and friends
until that migration was specifically fixed to loop).

The two new enum types (coursediscounttype, coursecouponscope) are
created ONCE, in public, by the first CREATE TABLE below — never
recreated inside a tenant schema's own loop iteration (that would create
a second, schema-scoped type with the same labels but a different
Postgres identity, same trap create_tenant_schema_tables's own docstring
explains for every other shared enum). Each tenant schema's own
course_coupons table just references the bare (unqualified) type name,
resolved through search_path's public fallback to the one, single
public.coursediscounttype/coursecouponscope — exactly how every other
tenant table already resolves OrgStatus, BadgeCriteria, etc. today.

Revision ID: f3b8d1a9c6e2
Revises: a9c2e5f6b8d4
Create Date: 2026-12-23

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import text
from sqlalchemy.dialects import postgresql

from app.core.multi_schema import run_in_tenant_schemas

revision = "f3b8d1a9c6e2"
down_revision = "a9c2e5f6b8d4"
branch_labels = None
depends_on = None

_COURSE_COUPONS_SQL = """
CREATE TABLE IF NOT EXISTS course_coupons (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    code VARCHAR(40) NOT NULL UNIQUE,
    discount_type coursediscounttype NOT NULL,
    discount_value INTEGER NOT NULL,
    scope coursecouponscope NOT NULL,
    course_id UUID REFERENCES courses(id),
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    max_redemptions INTEGER,
    per_user_limit INTEGER DEFAULT 1,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL
)
"""
_COURSE_COUPON_REDEMPTIONS_SQL = """
CREATE TABLE IF NOT EXISTS course_coupon_redemptions (
    id UUID PRIMARY KEY,
    coupon_id UUID NOT NULL REFERENCES course_coupons(id),
    course_id UUID NOT NULL REFERENCES courses(id),
    user_id UUID NOT NULL REFERENCES users(id),
    payment_id UUID NOT NULL UNIQUE REFERENCES course_enrolment_payments(id),
    discount_amount INTEGER NOT NULL,
    redeemed_at TIMESTAMPTZ NOT NULL
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_course_coupons_org_id ON course_coupons (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_course_coupons_code ON course_coupons (code)",
    "CREATE INDEX IF NOT EXISTS ix_course_coupon_redemptions_coupon_id ON course_coupon_redemptions (coupon_id)",
    "CREATE INDEX IF NOT EXISTS ix_course_coupon_redemptions_course_id ON course_coupon_redemptions (course_id)",
    "CREATE INDEX IF NOT EXISTS ix_course_coupon_redemptions_user_id ON course_coupon_redemptions (user_id)",
]
_DROP_SQL = [
    "DROP TABLE IF EXISTS course_coupon_redemptions",
    "DROP TABLE IF EXISTS course_coupons",
]


def _create_course_coupon_tables(connection) -> None:
    connection.execute(text(_COURSE_COUPONS_SQL))
    connection.execute(text(_COURSE_COUPON_REDEMPTIONS_SQL))
    for stmt in _IDX_SQL:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()

    # ---- shared (platform-wide): plain create, no loop ----
    op.create_table(
        "coupons",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(40), nullable=False, unique=True),
        sa.Column("discount_type", sa.Enum("PERCENT", "FLAT", name="discounttype"), nullable=False),
        sa.Column("discount_value", sa.Integer(), nullable=False),
        sa.Column("applicable_plans", postgresql.ARRAY(sa.String()), nullable=False, server_default="{}"),
        sa.Column("applicable_org_ids", postgresql.ARRAY(postgresql.UUID(as_uuid=True)), nullable=False, server_default="{}"),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("max_redemptions", sa.Integer(), nullable=True),
        sa.Column("per_org_limit", sa.Integer(), nullable=True, server_default="1"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_coupons_code", "coupons", ["code"])
    op.create_table(
        "coupon_redemptions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("coupon_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("coupons.id"), nullable=False),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("orgs.id"), nullable=False),
        sa.Column("payment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("org_payments.id"), nullable=False, unique=True),
        sa.Column("discount_amount", sa.Integer(), nullable=False),
        sa.Column("redeemed_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_coupon_redemptions_coupon_id", "coupon_redemptions", ["coupon_id"])
    op.create_index("ix_coupon_redemptions_org_id", "coupon_redemptions", ["org_id"])

    # ---- per-tenant: public first, then every already-provisioned org's own schema ----
    connection.execute(text("CREATE TYPE coursediscounttype AS ENUM ('PERCENT', 'FLAT')"))
    connection.execute(text("CREATE TYPE coursecouponscope AS ENUM ('COURSE', 'ORG_WIDE')"))
    _create_course_coupon_tables(connection)
    run_in_tenant_schemas(connection, lambda: _create_course_coupon_tables(connection))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: [connection.execute(text(s)) for s in _DROP_SQL])
    for stmt in _DROP_SQL:
        connection.execute(text(stmt))
    connection.execute(text("DROP TYPE IF EXISTS coursecouponscope"))
    connection.execute(text("DROP TYPE IF EXISTS coursediscounttype"))

    op.drop_index("ix_coupon_redemptions_org_id", table_name="coupon_redemptions")
    op.drop_index("ix_coupon_redemptions_coupon_id", table_name="coupon_redemptions")
    op.drop_table("coupon_redemptions")
    op.drop_index("ix_coupons_code", table_name="coupons")
    op.drop_table("coupons")
