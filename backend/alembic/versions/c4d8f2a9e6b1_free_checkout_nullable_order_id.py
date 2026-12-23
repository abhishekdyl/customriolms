"""allow a zero-amount checkout to skip Razorpay entirely

Revision ID: c4d8f2a9e6b1
Revises: b2c5e8f1a3d7
Create Date: 2026-12-23 16:40:00.000000

A 100%-off coupon (or any other way a checkout's total lands at exactly
0) can't go through Razorpay at all — Razorpay's own order.create()
rejects a zero-amount order outright, which is exactly what surfaced as
"Couldn't start checkout. Try again in a moment." on both the plan
upgrade screen and a course's paid-enrolment checkout. Fixed in
billing.py's create_checkout and courses.py's create_course_enrol_checkout:
a total of 0 now skips Razorpay and activates/enrols immediately,
recording a payment row with no Razorpay order behind it at all — so
razorpay_order_id has to actually allow NULL on both
org_payments (shared) and course_enrolment_payments (per-tenant).
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "c4d8f2a9e6b1"
down_revision = "b2c5e8f1a3d7"
branch_labels = None
depends_on = None

_TENANT_UP = "ALTER TABLE course_enrolment_payments ALTER COLUMN razorpay_order_id DROP NOT NULL"
_TENANT_DOWN = "ALTER TABLE course_enrolment_payments ALTER COLUMN razorpay_order_id SET NOT NULL"


def upgrade() -> None:
    connection = op.get_bind()
    # org_payments is shared (app.core.tenancy.SHARED_TABLES) — one copy, done once.
    connection.execute(text("ALTER TABLE org_payments ALTER COLUMN razorpay_order_id DROP NOT NULL"))
    # course_enrolment_payments is per-tenant — public.* (the shared/
    # not-yet-provisioned path) plus every already-provisioned org schema.
    connection.execute(text(_TENANT_UP))
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_TENANT_UP)))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: connection.execute(text(_TENANT_DOWN)))
    connection.execute(text(_TENANT_DOWN))
    connection.execute(text("ALTER TABLE org_payments ALTER COLUMN razorpay_order_id SET NOT NULL"))
