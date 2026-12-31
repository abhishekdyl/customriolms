"""Certificates — assessment_id + nullable course_id

A certificate can now be earned from an Assessment pass (Phase 3 of the
Independent Assessment Management System) instead of only a course
completion — see Certificate's own docstring on why these stay plain,
unconstrained UUID columns (same reasoning as course_id/template_id
already had) and why exactly one of course_id/assessment_id is
required at the app layer rather than a DB constraint.

certificates is a SHARED table (app.core.tenancy.SHARED_TABLES), so
this migration runs once against public only — no run_in_tenant_
schemas here, unlike every per-tenant migration before it.

Revision ID: d8f3a1c6e9b2
Revises: c5e2a8f1b7d4
Create Date: 2026-12-31 13:35:00.000000
"""
from alembic import op
from sqlalchemy import text

revision = "d8f3a1c6e9b2"
down_revision = "c5e2a8f1b7d4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()
    connection.execute(text("ALTER TABLE certificates ALTER COLUMN course_id DROP NOT NULL"))
    connection.execute(text("ALTER TABLE certificates ADD COLUMN IF NOT EXISTS assessment_id UUID"))


def downgrade() -> None:
    connection = op.get_bind()
    connection.execute(text("ALTER TABLE certificates DROP COLUMN IF EXISTS assessment_id"))
    connection.execute(text("ALTER TABLE certificates ALTER COLUMN course_id SET NOT NULL"))
