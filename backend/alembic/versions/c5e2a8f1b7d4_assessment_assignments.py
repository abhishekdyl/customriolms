"""Assessment Assignments — assessment_assignments + assessment_assignment_targets tables

Phase 2 of the Independent Assessment Management System — the "kisko
test dena hai" half, on top of b3c7d1e9f4a6's Assessment/
AssessmentQuestion. No assessment_assignment_users table — eligible
users are resolved on demand (see assessment_assignment_service.py and
assessment_assignment_target's own docstring on why).

PER-TENANT, same pattern as b3c7d1e9f4a6/f7a1c9d3e8b2 before it.

Revision ID: c5e2a8f1b7d4
Revises: b3c7d1e9f4a6
Create Date: 2026-12-31 13:20:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "c5e2a8f1b7d4"
down_revision = "b3c7d1e9f4a6"
branch_labels = None
depends_on = None

_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessment_assignments (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    start_at TIMESTAMPTZ,
    due_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    late_submission_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    max_attempts_override INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""
_TARGETS_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessment_assignment_targets (
    id UUID PRIMARY KEY,
    assignment_id UUID NOT NULL REFERENCES assessment_assignments(id) ON DELETE CASCADE,
    target_type VARCHAR(20) NOT NULL,
    target_id UUID
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_assessment_assignments_org_id ON assessment_assignments (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_assignments_assessment_id ON assessment_assignments (assessment_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_assignment_targets_assignment_id ON assessment_assignment_targets (assignment_id)",
]
_DROP_SQL = [
    "DROP TABLE IF EXISTS assessment_assignment_targets",
    "DROP TABLE IF EXISTS assessment_assignments",
]


def _create_tables(connection) -> None:
    connection.execute(text(_TABLE_SQL))
    connection.execute(text(_TARGETS_TABLE_SQL))
    for stmt in _IDX_SQL:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    _create_tables(connection)
    run_in_tenant_schemas(connection, lambda: _create_tables(connection))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: [connection.execute(text(s)) for s in _DROP_SQL])
    for stmt in _DROP_SQL:
        connection.execute(text(stmt))
