"""course_groups: make course_id nullable (org-wide Course Groups page)

Revision ID: d3e7a9c2f5b1
Revises: c2f8a4b6d1e9
Create Date: 2026-12-30 13:10:00.000000

Course Groups was, until now, strictly a per-course concept — a group
only ever existed nested inside the one course it was created for (see
app.models.course_group.CourseGroup's own docstring). The new org-wide
"Course Groups" page (Learning Management section) needs a group to be
creatable independent of any course and then assigned to one later, or
unassigned back to independent — so course_id has to allow NULL.
Nothing about the per-course "Groups" tab changes: a group that IS
assigned to a course still behaves exactly as before (gating, due
dates, reporting), this just also allows the "not assigned to any
course yet" state the new page introduces.

course_groups is a per-tenant table (not in app.core.tenancy.
SHARED_TABLES), so this runs against public.* (the shared/
not-yet-provisioned path) plus every already-provisioned org schema,
same pattern as a7c3d8e2f1b5 before it.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "d3e7a9c2f5b1"
down_revision = "c2f8a4b6d1e9"
branch_labels = None
depends_on = None

_TENANT_UP = [
    "ALTER TABLE course_groups ALTER COLUMN course_id DROP NOT NULL",
]
_TENANT_DOWN = [
    # Any already-independent (course_id IS NULL) group would violate
    # the restored NOT NULL — same "best-effort downgrade" tradeoff
    # every other additive migration here takes; deleting those rows
    # outright would be more destructive than leaving them to fail the
    # ALTER TABLE if any exist, so this step is deliberately left to
    # error rather than silently drop groups.
    "ALTER TABLE course_groups ALTER COLUMN course_id SET NOT NULL",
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
