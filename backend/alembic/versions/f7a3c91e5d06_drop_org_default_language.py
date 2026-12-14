"""drop org default_language

Revision ID: f7a3c91e5d06
Revises: e5f1b7a2c903
Create Date: 2026-12-14 00:00:00.000000

Reverts the previous migration's `orgs.default_language` column — the
"Default language for this organization" scenario was dropped per the
user's own call: each member already sets their own UI language via
User.preferred_language (Moodle's per-profile "Preferred language"),
so a second, org-wide default on top of that was unneeded complexity.
"""
from alembic import op
import sqlalchemy as sa

revision = "f7a3c91e5d06"
down_revision = "e5f1b7a2c903"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("orgs", "default_language")


def downgrade() -> None:
    op.add_column("orgs", sa.Column("default_language", sa.String(length=5), nullable=True))
