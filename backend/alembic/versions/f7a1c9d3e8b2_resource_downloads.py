"""Resource Downloads — resource_downloads table

Tracks a learner opening/downloading a module's own file (WATCH video,
READ document, SCORM package) — see app.models.resource_download's own
docstring. Backs the new "Resources Used" admin report.

PER-TENANT, same as module_progress/course_groups/course_info_fields
before it — created in public first (the path a not-yet-provisioned
org's tables live in), then replayed into every already-provisioned
tenant schema too, same pattern as e4f8b2a6c1d9 (course custom fields).

Revision ID: f7a1c9d3e8b2
Revises: e4f8b2a6c1d9
Create Date: 2026-12-30 15:50:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "f7a1c9d3e8b2"
down_revision = "e4f8b2a6c1d9"
branch_labels = None
depends_on = None

_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS resource_downloads (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES orgs(id),
    user_id UUID NOT NULL REFERENCES users(id),
    course_id UUID NOT NULL REFERENCES courses(id),
    module_id UUID NOT NULL REFERENCES modules(id),
    downloaded_at TIMESTAMPTZ NOT NULL
)
"""
_IDX_SQL = [
    "CREATE INDEX IF NOT EXISTS ix_resource_downloads_org_id ON resource_downloads (org_id)",
    "CREATE INDEX IF NOT EXISTS ix_resource_downloads_user_id ON resource_downloads (user_id)",
    "CREATE INDEX IF NOT EXISTS ix_resource_downloads_course_id ON resource_downloads (course_id)",
    "CREATE INDEX IF NOT EXISTS ix_resource_downloads_module_id ON resource_downloads (module_id)",
]
_DROP_SQL = ["DROP TABLE IF EXISTS resource_downloads"]


def _create_table(connection) -> None:
    connection.execute(text(_TABLE_SQL))
    for stmt in _IDX_SQL:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    _create_table(connection)
    run_in_tenant_schemas(connection, lambda: _create_table(connection))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: [connection.execute(text(s)) for s in _DROP_SQL])
    for stmt in _DROP_SQL:
        connection.execute(text(stmt))
