"""Per-org capability overrides for Team Lead / Learner

Revision ID: f0a1b2c3d4e5
Revises: e9f0a1b2c3d4
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "f0a1b2c3d4e5"
down_revision = "e9f0a1b2c3d4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orgs", sa.Column("team_lead_capabilities", sa.ARRAY(sa.String()), nullable=True))
    op.add_column("orgs", sa.Column("learner_capabilities", sa.ARRAY(sa.String()), nullable=True))


def downgrade() -> None:
    op.drop_column("orgs", "learner_capabilities")
    op.drop_column("orgs", "team_lead_capabilities")
