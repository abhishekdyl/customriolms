"""notification_templates: add button_url

Revision ID: a7c3d8e2f1b5
Revises: f3a8e9c1b2d4
Create Date: 2026-12-29 15:05:00.000000

The template editor has a Button label field but nowhere to say where
that button actually links to — this adds that URL, which can itself
contain {{merge_field}} tokens (rendered the same way the Subject/Text
fields are). Defaults to '' (no link; a button with a label but no URL
renders a "#" placeholder in the preview and isn't clickable wherever
it's actually sent).

notification_templates is a per-tenant table (not in
app.core.tenancy.SHARED_TABLES), so this runs against public.* (the
shared/not-yet-provisioned path) plus every already-provisioned org
schema, same pattern as f3a8e9c1b2d4 and e1f4a7c2d9b3 before it.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "a7c3d8e2f1b5"
down_revision = "f3a8e9c1b2d4"
branch_labels = None
depends_on = None

_TENANT_UP = [
    "ALTER TABLE notification_templates ADD COLUMN button_url VARCHAR(500) NOT NULL DEFAULT ''",
]
_TENANT_DOWN = [
    "ALTER TABLE notification_templates DROP COLUMN button_url",
]


def _run_all(connection, statements: list[str]) -> None:
    for stmt in statements:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    _run_all(connection, _TENANT_UP)
    run_in_tenant_schemas(connection, lambda: _run_all(connection, _TENANT_UP))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: _run_all(connection, _TENANT_DOWN))
    _run_all(connection, _TENANT_DOWN)
