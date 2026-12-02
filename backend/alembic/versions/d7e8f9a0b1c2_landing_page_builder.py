"""Org landing page builder

Revision ID: d7e8f9a0b1c2
Revises: c4d5e6f7a8b9
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "d7e8f9a0b1c2"
down_revision = "c4d5e6f7a8b9"
branch_labels = None
depends_on = None

# Labels are the Python enum MEMBER NAMES (uppercase), not their lowercase
# .value strings — matching this codebase's existing convention (see e.g.
# ModuleType in app/models/module.py, stored the same way) where
# SQLAlchemy's default Enum binding writes a str-Enum's .name to the DB,
# not its .value.
landing_page_section_type = postgresql.ENUM(
    "NAVBAR", "HERO", "FEATURE", "CTA", "FOOTER", "STATS", "TESTIMONIALS",
    "LOGO_CLOUD", "FAQ", "GALLERY", "VIDEO", "TEAM",
    name="landingpagesectiontype",
)


def upgrade() -> None:
    op.add_column("orgs", sa.Column("landing_page_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.alter_column("orgs", "landing_page_enabled", server_default=None)

    # Don't call landing_page_section_type.create() separately — passing
    # the ENUM object straight into create_table's column below already
    # makes SQLAlchemy emit CREATE TYPE for it; calling both means two
    # CREATE TYPE statements for the same name and the second one fails.
    op.create_table(
        "landing_page_sections",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("orgs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("type", landing_page_section_type, nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("data", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_landing_page_sections_org_id", "landing_page_sections", ["org_id"])


def downgrade() -> None:
    op.drop_index("ix_landing_page_sections_org_id", table_name="landing_page_sections")
    op.drop_table("landing_page_sections")
    landing_page_section_type.drop(op.get_bind())
    op.drop_column("orgs", "landing_page_enabled")
