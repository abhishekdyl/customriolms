"""category hierarchy (description + parent_id) and team description

Revision ID: d7a1f3c8b9e2
Revises: c4d8f2a9e6b1
Create Date: 2026-12-24 12:00:00.000000

Course categories can now nest under one another (up to
category_service.MAX_CATEGORY_DEPTH levels) and carry a free-text
description, same as question_banks already did. Teams get a
description column too. Both `categories` and `teams` are per-tenant
tables (not in app.core.tenancy.SHARED_TABLES), so this runs against
public.* (the shared/not-yet-provisioned path) plus every
already-provisioned org schema, same pattern as
c4d8f2a9e6b1_free_checkout_nullable_order_id.py.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "d7a1f3c8b9e2"
down_revision = "c4d8f2a9e6b1"
branch_labels = None
depends_on = None

_TENANT_UP = [
    "ALTER TABLE categories ADD COLUMN description VARCHAR(500)",
    "ALTER TABLE categories ADD COLUMN parent_id UUID REFERENCES categories(id)",
    "CREATE INDEX ix_categories_parent_id ON categories (parent_id)",
    "ALTER TABLE teams ADD COLUMN description VARCHAR(500)",
]
_TENANT_DOWN = [
    "ALTER TABLE teams DROP COLUMN description",
    "DROP INDEX ix_categories_parent_id",
    "ALTER TABLE categories DROP COLUMN parent_id",
    "ALTER TABLE categories DROP COLUMN description",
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
