"""Assessment Attempts — assessment_attempts + assessment_attempt_answers tables

Phase 3 of the Independent Assessment Management System — the "user ne
test kaise diya" half, on top of Phase 2's AssessmentAssignment.

PER-TENANT, same pattern as c5e2a8f1b7d4/b3c7d1e9f4a6 before it.

Revision ID: e9a4c2d7f1b8
Revises: d8f3a1c6e9b2
Create Date: 2026-12-31 13:50:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "e9a4c2d7f1b8"
down_revision = "d8f3a1c6e9b2"
branch_labels = None
depends_on = None

_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessment_attempts (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    user_id UUID NOT NULL REFERENCES users(id),
    assessment_id UUID NOT NULL REFERENCES assessments(id),
    assignment_id UUID NOT NULL REFERENCES assessment_assignments(id) ON DELETE CASCADE,
    attempt_number INTEGER NOT NULL,
    assessment_version INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'in_progress',
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    submitted_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    score_percent INTEGER,
    earned_points INTEGER,
    total_points INTEGER,
    passed BOOLEAN
)
"""
_ANSWERS_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessment_attempt_answers (
    id UUID PRIMARY KEY,
    attempt_id UUID NOT NULL REFERENCES assessment_attempts(id) ON DELETE CASCADE,
    question_id UUID,
    position INTEGER NOT NULL DEFAULT 0,
    question_type VARCHAR(20) NOT NULL,
    question_text TEXT,
    question_image_key VARCHAR(500),
    options_json JSONB NOT NULL DEFAULT '[]',
    correct_option_id VARCHAR(50),
    accepted_answers TEXT[] NOT NULL DEFAULT '{}',
    points INTEGER NOT NULL DEFAULT 1,
    negative_marks INTEGER NOT NULL DEFAULT 0,
    selected_option_id VARCHAR(50),
    text_answer TEXT,
    file_key VARCHAR(500),
    answered_at TIMESTAMPTZ,
    is_correct BOOLEAN,
    awarded_points INTEGER,
    needs_manual_review BOOLEAN NOT NULL DEFAULT FALSE
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_assessment_attempts_org_id ON assessment_attempts (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_attempts_user_id ON assessment_attempts (user_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_attempts_assessment_id ON assessment_attempts (assessment_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_attempts_assignment_id ON assessment_attempts (assignment_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_attempt_answers_attempt_id ON assessment_attempt_answers (attempt_id)",
]
_DROP_SQL = [
    "DROP TABLE IF EXISTS assessment_attempt_answers",
    "DROP TABLE IF EXISTS assessment_attempts",
]


def _create_tables(connection) -> None:
    connection.execute(text(_TABLE_SQL))
    connection.execute(text(_ANSWERS_TABLE_SQL))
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
