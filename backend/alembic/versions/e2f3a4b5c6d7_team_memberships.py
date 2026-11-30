"""team_memberships — a user can belong to several teams at once

Revision ID: e2f3a4b5c6d7
Revises: 1a2b3c4d5e6f
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "e2f3a4b5c6d7"
down_revision = "1a2b3c4d5e6f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "team_memberships",
        sa.Column("team_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    # Backfill: every existing user.team_id becomes their first
    # membership row, so nothing that already relied on team_id "quietly
    # loses" that team now that TeamMembership is the real source of
    # truth for who's on a team.
    op.execute(
        "INSERT INTO team_memberships (team_id, user_id) "
        "SELECT team_id, id FROM users WHERE team_id IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_table("team_memberships")
