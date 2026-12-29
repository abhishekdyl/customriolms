"""orgs portal banner layout fields (Branding → Logo and banner layout tab)

Revision ID: c2f8a4b6d1e9
Revises: b4d7e1a9c3f6
Create Date: 2026-12-29 13:30:00.000000

Two small fields discovered missing from b4d7e1a9c3f6 once the Branding
tabs' own frontend was being built out — same public-schema-only
pattern as that migration (orgs is a shared table).
"""
from alembic import op

revision = "c2f8a4b6d1e9"
down_revision = "b4d7e1a9c3f6"
branch_labels = None
depends_on = None

_PUBLIC_ONLY_UP = [
    "ALTER TABLE orgs ADD COLUMN portal_banner_panel_position VARCHAR(10) NOT NULL DEFAULT 'right'",
    "ALTER TABLE orgs ADD COLUMN portal_show_banner_on_registration BOOLEAN NOT NULL DEFAULT TRUE",
]
_PUBLIC_ONLY_DOWN = [
    "ALTER TABLE orgs DROP COLUMN portal_banner_panel_position",
    "ALTER TABLE orgs DROP COLUMN portal_show_banner_on_registration",
]


def upgrade() -> None:
    for stmt in _PUBLIC_ONLY_UP:
        op.execute(stmt)


def downgrade() -> None:
    for stmt in reversed(_PUBLIC_ONLY_DOWN):
        op.execute(stmt)
