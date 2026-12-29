"""notification_templates: add category (Accounts/Courses/Certificates
tab grouping)

Revision ID: f3a8e9c1b2d4
Revises: e1f4a7c2d9b3
Create Date: 2026-12-29 14:45:00.000000

The Email templates page now groups templates into category tabs
(Accounts / Courses / Certificates) instead of one flat list. This is
purely a UI grouping — it doesn't change which trigger fires which
template — so it's a single new column with a sane default ("course",
which is already right for 3 of the 5 seeded templates) plus a one-time
backfill for the two that aren't: "Welcome invite" -> "account" and
"Certificate earned" -> "certificate". A brand-new, org-created custom
template defaults to "course" too; the editor lets an admin move it.

notification_templates is a per-tenant table (not in
app.core.tenancy.SHARED_TABLES), so this runs against public.* (the
shared/not-yet-provisioned path) plus every already-provisioned org
schema, same pattern as e1f4a7c2d9b3 and d7a1f3c8b9e2 before it.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "f3a8e9c1b2d4"
down_revision = "e1f4a7c2d9b3"
branch_labels = None
depends_on = None

_TENANT_UP = [
    "ALTER TABLE notification_templates ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'course'",
    "UPDATE notification_templates SET category = 'account' WHERE name = 'Welcome invite'",
    "UPDATE notification_templates SET category = 'certificate' WHERE name = 'Certificate earned'",
]
_TENANT_DOWN = [
    "ALTER TABLE notification_templates DROP COLUMN category",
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
