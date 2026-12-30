"""Custom Course Fields — course_info_fields/course_info_data

Same UserInfoField/UserInfoData split as 2b7e4f9a1c56 (custom profile
fields), just for a course instead of a user — see
app.models.course_field's own docstring for the design.

Both tables are PER-TENANT (an Org Admin's own course field
definitions/values, same as courses/course_groups themselves) — created
in public first (the path a not-yet-provisioned org's tables live in),
then replayed into every already-provisioned tenant schema too, same
pattern as f3b8d1a9c6e2 (course_coupons) before it. The new
coursefieldtype enum is created ONCE, in public, never recreated inside
a tenant schema's own loop iteration — each tenant schema's
course_info_fields table just references the bare (unqualified) type
name, resolved through search_path's public fallback.

Revision ID: e4f8b2a6c1d9
Revises: d3e7a9c2f5b1
Create Date: 2026-12-30 13:40:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "e4f8b2a6c1d9"
down_revision = "d3e7a9c2f5b1"
branch_labels = None
depends_on = None

_FIELDS_SQL = """
CREATE TABLE IF NOT EXISTS course_info_fields (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    shortname VARCHAR(100) NOT NULL,
    name VARCHAR(200) NOT NULL,
    field_type coursefieldtype NOT NULL,
    options VARCHAR[] NOT NULL DEFAULT '{}',
    required BOOLEAN NOT NULL DEFAULT false,
    sortorder INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_course_info_fields_org_shortname UNIQUE (org_id, shortname)
)
"""
_DATA_SQL = """
CREATE TABLE IF NOT EXISTS course_info_data (
    id UUID PRIMARY KEY,
    field_id UUID NOT NULL REFERENCES course_info_fields(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    value TEXT,
    CONSTRAINT uq_course_info_data_field_course UNIQUE (field_id, course_id)
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_course_info_fields_org_id ON course_info_fields (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_course_info_data_field_id ON course_info_data (field_id)",
    "CREATE INDEX IF NOT EXISTS ix_course_info_data_course_id ON course_info_data (course_id)",
]
_DROP_SQL = [
    "DROP TABLE IF EXISTS course_info_data",
    "DROP TABLE IF EXISTS course_info_fields",
]


def _create_tables(connection) -> None:
    connection.execute(text(_FIELDS_SQL))
    connection.execute(text(_DATA_SQL))
    for stmt in _IDX_SQL:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    connection.execute(text("CREATE TYPE coursefieldtype AS ENUM ('input', 'textarea', 'checkbox', 'radio', 'select', 'datetime')"))
    _create_tables(connection)
    run_in_tenant_schemas(connection, lambda: _create_tables(connection))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: [connection.execute(text(s)) for s in _DROP_SQL])
    for stmt in _DROP_SQL:
        connection.execute(text(stmt))
    connection.execute(text("DROP TYPE IF EXISTS coursefieldtype"))
