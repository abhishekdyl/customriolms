"""add module default_quiz_language

Revision ID: b4f9d1c6e832
Revises: a7c2e94f1b36
Create Date: 2026-12-11 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa

revision = "b4f9d1c6e832"
down_revision = "a7c2e94f1b36"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("modules", sa.Column("default_quiz_language", sa.String(length=5), nullable=True))


def downgrade() -> None:
    op.drop_column("modules", "default_quiz_language")
