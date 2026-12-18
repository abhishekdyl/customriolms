"""Add course_suspensions table — per-course, per-user suspension history

Revision ID: 247b9372f91d
Revises: f0a60f997cf1
Create Date: 2026-12-18

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "247b9372f91d"
down_revision = "f0a60f997cf1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "course_suspensions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("orgs.id"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("suspended_from", sa.DateTime(timezone=True), nullable=False),
        sa.Column("suspended_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_course_suspensions_org_id", "course_suspensions", ["org_id"])
    op.create_index("ix_course_suspensions_course_id", "course_suspensions", ["course_id"])
    op.create_index("ix_course_suspensions_user_id", "course_suspensions", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_course_suspensions_user_id", table_name="course_suspensions")
    op.drop_index("ix_course_suspensions_course_id", table_name="course_suspensions")
    op.drop_index("ix_course_suspensions_org_id", table_name="course_suspensions")
    op.drop_table("course_suspensions")
