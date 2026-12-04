"""add curriculum landing page section type

Revision ID: b1c2d3e4f5a6
Revises: d7e8f9a0b1c2

Adds the "curriculum" value to the landingpagesectiontype enum — a new
section type (heading/subheading, 2-3 toggleable tracks, each showing 3
numbered steps) rendered and edited entirely from `data` (see
LandingPageSection's own docstring), so no other schema change is
needed. Pure additive — no existing row's type changes.
"""
from alembic import op

revision = "b1c2d3e4f5a6"
down_revision = "d7e8f9a0b1c2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Postgres enums can't add a value inside the same transaction a
    # dependent change is made in on older server versions, but ALTER
    # TYPE ... ADD VALUE on its own is safe to run directly. SQLAlchemy
    # stores a Python str-Enum's *member name* in Postgres by default,
    # not its .value — hence 'CURRICULUM' (uppercase) here, matching the
    # existing NAVBAR/HERO/.../TEAM values, not the lowercase
    # "curriculum" used as LandingPageSectionType.CURRICULUM's Python-side
    # value.
    op.execute("ALTER TYPE landingpagesectiontype ADD VALUE IF NOT EXISTS 'CURRICULUM'")


def downgrade() -> None:
    # Postgres has no "DROP VALUE" for enums — removing 'curriculum' from
    # landingpagesectiontype would require rebuilding the type and is
    # intentionally left out; any existing curriculum section rows would
    # need migrating off the type first anyway.
    pass
