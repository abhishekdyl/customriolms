"""Assessments — assessments + assessment_questions tables

Phase 1 of the Independent Assessment Management System (Assessment /
Assignment / Attempt kept as three separate concerns per the org
admin's own planning doc). This migration only creates the
"what to test" half — Assessment + its questions. Assignment
(Phase 2) and Attempt (Phase 3) tables land in later migrations once
those phases are built.

PER-TENANT, same as resource_downloads/module_progress/course_groups
before it — created in public first (the path a not-yet-provisioned
org's tables live in), then replayed into every already-provisioned
tenant schema too, same pattern as f7a1c9d3e8b2.

Revision ID: b3c7d1e9f4a6
Revises: f7a1c9d3e8b2
Create Date: 2026-12-31 13:10:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "b3c7d1e9f4a6"
down_revision = "f7a1c9d3e8b2"
branch_labels = None
depends_on = None

_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessments (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    name VARCHAR(200) NOT NULL,
    description TEXT,
    instructions TEXT,
    category_id UUID REFERENCES categories(id),
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    version INTEGER NOT NULL DEFAULT 1,
    passing_marks INTEGER NOT NULL DEFAULT 0,
    duration_minutes INTEGER,
    max_attempts INTEGER NOT NULL DEFAULT 1,
    negative_marking BOOLEAN NOT NULL DEFAULT FALSE,
    negative_marks_per_wrong INTEGER NOT NULL DEFAULT 0,
    shuffle_questions BOOLEAN NOT NULL DEFAULT FALSE,
    result_visibility VARCHAR(20) NOT NULL DEFAULT 'immediate',
    allow_answer_review BOOLEAN NOT NULL DEFAULT TRUE,
    multi_attempt_rule VARCHAR(20) NOT NULL DEFAULT 'highest',
    skill_ids UUID[] NOT NULL DEFAULT '{}',
    cert_template_id UUID REFERENCES cert_templates(id),
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""
_QUESTIONS_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS assessment_questions (
    id UUID PRIMARY KEY,
    assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    type VARCHAR(20) NOT NULL DEFAULT 'mcq',
    text TEXT,
    image_key VARCHAR(500),
    options_json JSONB NOT NULL DEFAULT '[]',
    correct_option_id VARCHAR(50),
    accepted_answers TEXT[] NOT NULL DEFAULT '{}',
    points INTEGER NOT NULL DEFAULT 1,
    negative_marks INTEGER
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_assessments_org_id ON assessments (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_assessment_questions_assessment_id ON assessment_questions (assessment_id)",
]
_DROP_SQL = [
    "DROP TABLE IF EXISTS assessment_questions",
    "DROP TABLE IF EXISTS assessments",
]


def _create_tables(connection) -> None:
    connection.execute(text(_TABLE_SQL))
    connection.execute(text(_QUESTIONS_TABLE_SQL))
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
