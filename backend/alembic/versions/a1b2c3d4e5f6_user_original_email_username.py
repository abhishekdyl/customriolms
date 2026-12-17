"""user original_email/original_username

Revision ID: a1b2c3d4e5f6
Revises: f7a3c91e5d06
Create Date: 2026-12-17 00:00:00.000000

Backs the "deactivate frees the email/username for reuse" fix (Moodle's
own delete-user convention): remove_user (app/api/v1/users.py) now
overwrites a deactivated user's email/username with a guaranteed-unique
placeholder the moment they're removed, since both columns are
unconditionally unique and would otherwise block a genuinely fresh
account ever reusing that email/username. These two new columns
preserve the real values for display (UserOut's own
_restore_original_identity_when_deactivated validator reads them back
out) — NULL for every user that's never been deactivated.

`users` is a SHARED table (app/core/tenancy.SHARED_TABLES), so this
runs exactly once against public, same as every migration before the
schema-per-tenant split — no run_in_tenant_schemas needed (see
app/core/multi_schema.py's docstring for when that IS needed).
"""
from alembic import op
import sqlalchemy as sa

revision = "a1b2c3d4e5f6"
down_revision = "f7a3c91e5d06"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("original_email", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("original_username", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "original_username")
    op.drop_column("users", "original_email")
