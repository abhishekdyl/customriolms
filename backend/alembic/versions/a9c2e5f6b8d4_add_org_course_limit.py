"""add Org.course_limit (per-plan course-count cap, mirrors user_limit)

Adds course_limit (nullable Integer — None = unlimited, Enterprise's
plan default) and backfills every EXISTING org to its own plan's
default up front, in the same migration, rather than repeating the
flat-server_default-then-separate-backfill mistake user_limit's
history had to correct later for storage_limit_mb (see
b6c7d8e9f0a1_backfill_storage_limit.py's own docstring).

New orgs created after this migration already get the right per-plan
value (orgs.py/auth.py set it explicitly on create, same as
user_limit/storage_limit_mb) — this just establishes it for rows that
existed before the column did.

Revision ID: a9c2e5f6b8d4
Revises: e4a1f0b2c7d3
Create Date: 2026-12-22

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import text

# revision identifiers, used by Alembic.
revision = "a9c2e5f6b8d4"
down_revision = "e4a1f0b2c7d3"
branch_labels = None
depends_on = None

# Postgres stores this enum column by the Python Enum member's NAME
# (FREE/STARTER/GROWTH/ENTERPRISE), not its lowercase .value — same
# convention b6c7d8e9f0a1 (storage_limit_mb's own backfill) used.
PLAN_COURSE_LIMITS = {"FREE": 1, "STARTER": 5, "GROWTH": 50, "ENTERPRISE": None}


def upgrade() -> None:
    op.add_column("orgs", sa.Column("course_limit", sa.Integer(), nullable=True))
    conn = op.get_bind()
    for plan, limit in PLAN_COURSE_LIMITS.items():
        if limit is None:
            conn.execute(text("UPDATE orgs SET course_limit = NULL WHERE plan = :plan"), {"plan": plan})
        else:
            conn.execute(text("UPDATE orgs SET course_limit = :limit WHERE plan = :plan"), {"limit": limit, "plan": plan})


def downgrade() -> None:
    op.drop_column("orgs", "course_limit")
