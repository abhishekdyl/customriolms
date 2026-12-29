"""orgs portal branding fields (Organization Settings → Branding)

Revision ID: b4d7e1a9c3f6
Revises: a7c3d8e2f1b5
Create Date: 2026-12-29 13:00:00.000000

Adds the whole "Branding" settings-UI field set to `orgs` — portal-wide
look-and-feel an Org Admin configures from the new Organization Settings
page's Branding tabs (Logo and colour / Font and size / Menu and footer /
Sign-in page / Registration page / Logo and banner layout / Pattern).

This is additive and settings-UI-only for now — see org_branding_service.py's
module docstring. orgs is a shared/platform table (not per-tenant — see
app/core/multi_schema.py / app/core/tenancy.py's SHARED_TABLES), so, same
as e1f4a7c2d9b3's brand_color column, this runs against the public schema
only, no run_in_tenant_schemas loop needed.
"""
from alembic import op

revision = "b4d7e1a9c3f6"
down_revision = "a7c3d8e2f1b5"
branch_labels = None
depends_on = None

_PUBLIC_ONLY_UP = [
    "ALTER TABLE orgs ADD COLUMN portal_brand_color VARCHAR(7) NOT NULL DEFAULT '#4F46E5'",
    "ALTER TABLE orgs ADD COLUMN portal_button_color VARCHAR(7) NOT NULL DEFAULT '#4F46E5'",
    "ALTER TABLE orgs ADD COLUMN portal_logo_dark_mode VARCHAR(20) NOT NULL DEFAULT 'as_is'",
    "ALTER TABLE orgs ADD COLUMN portal_logo_dark_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_favicon_source VARCHAR(20) NOT NULL DEFAULT 'logo'",
    "ALTER TABLE orgs ADD COLUMN portal_favicon_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_text_size_admin INTEGER NOT NULL DEFAULT 14",
    "ALTER TABLE orgs ADD COLUMN portal_text_size_learner INTEGER NOT NULL DEFAULT 15",
    "ALTER TABLE orgs ADD COLUMN portal_font_choice VARCHAR(40) NOT NULL DEFAULT 'inter'",
    "ALTER TABLE orgs ADD COLUMN portal_custom_font_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_menu_footer_display VARCHAR(10) NOT NULL DEFAULT 'logo'",
    "ALTER TABLE orgs ADD COLUMN portal_menu_logo_size INTEGER NOT NULL DEFAULT 100",
    "ALTER TABLE orgs ADD COLUMN portal_footer_copyright_enabled BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE orgs ADD COLUMN portal_footer_copyright_text VARCHAR(300) NOT NULL DEFAULT '© {year} — all rights reserved.'",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_heading VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_subtext VARCHAR(500) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_banner_headline VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_banner_message VARCHAR(500) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_banner_image_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_sign_in_banner_image_phone_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_registration_same_as_sign_in BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE orgs ADD COLUMN portal_registration_heading VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_registration_subtext VARCHAR(500) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_registration_banner_headline VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_registration_banner_message VARCHAR(500) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_registration_banner_image_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_registration_banner_image_phone_key VARCHAR(300)",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_choice VARCHAR(20) NOT NULL DEFAULT 'squares'",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_style VARCHAR(20) NOT NULL DEFAULT 'large_single'",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_movement VARCHAR(10) NOT NULL DEFAULT 'still'",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_words VARCHAR(2000) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_text_around_wheels VARCHAR(100) NOT NULL DEFAULT ''",
    "ALTER TABLE orgs ADD COLUMN portal_pattern_text_middle_of_wheels VARCHAR(100) NOT NULL DEFAULT ''",
]

_PUBLIC_ONLY_DOWN = [
    "ALTER TABLE orgs DROP COLUMN portal_brand_color",
    "ALTER TABLE orgs DROP COLUMN portal_button_color",
    "ALTER TABLE orgs DROP COLUMN portal_logo_dark_mode",
    "ALTER TABLE orgs DROP COLUMN portal_logo_dark_key",
    "ALTER TABLE orgs DROP COLUMN portal_favicon_source",
    "ALTER TABLE orgs DROP COLUMN portal_favicon_key",
    "ALTER TABLE orgs DROP COLUMN portal_text_size_admin",
    "ALTER TABLE orgs DROP COLUMN portal_text_size_learner",
    "ALTER TABLE orgs DROP COLUMN portal_font_choice",
    "ALTER TABLE orgs DROP COLUMN portal_custom_font_key",
    "ALTER TABLE orgs DROP COLUMN portal_menu_footer_display",
    "ALTER TABLE orgs DROP COLUMN portal_menu_logo_size",
    "ALTER TABLE orgs DROP COLUMN portal_footer_copyright_enabled",
    "ALTER TABLE orgs DROP COLUMN portal_footer_copyright_text",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_heading",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_subtext",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_banner_headline",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_banner_message",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_banner_image_key",
    "ALTER TABLE orgs DROP COLUMN portal_sign_in_banner_image_phone_key",
    "ALTER TABLE orgs DROP COLUMN portal_registration_same_as_sign_in",
    "ALTER TABLE orgs DROP COLUMN portal_registration_heading",
    "ALTER TABLE orgs DROP COLUMN portal_registration_subtext",
    "ALTER TABLE orgs DROP COLUMN portal_registration_banner_headline",
    "ALTER TABLE orgs DROP COLUMN portal_registration_banner_message",
    "ALTER TABLE orgs DROP COLUMN portal_registration_banner_image_key",
    "ALTER TABLE orgs DROP COLUMN portal_registration_banner_image_phone_key",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_choice",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_style",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_movement",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_words",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_text_around_wheels",
    "ALTER TABLE orgs DROP COLUMN portal_pattern_text_middle_of_wheels",
]


def upgrade() -> None:
    for stmt in _PUBLIC_ONLY_UP:
        op.execute(stmt)


def downgrade() -> None:
    for stmt in reversed(_PUBLIC_ONLY_DOWN):
        op.execute(stmt)
