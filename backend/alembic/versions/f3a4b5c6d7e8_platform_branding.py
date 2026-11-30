"""Platform branding — customizable login/register page text + logo

Revision ID: f3a4b5c6d7e8
Revises: e2f3a4b5c6d7
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "f3a4b5c6d7e8"
down_revision = "e2f3a4b5c6d7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("platform_settings", sa.Column("brand_name", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("brand_logo_key", sa.String(300), nullable=True))
    op.add_column("platform_settings", sa.Column("brand_panel_position", sa.String(10), nullable=False, server_default="left"))
    op.add_column("platform_settings", sa.Column("brand_tagline", sa.String(300), nullable=True))
    op.add_column("platform_settings", sa.Column("brand_features", postgresql.ARRAY(sa.String()), nullable=True))
    op.add_column("platform_settings", sa.Column("brand_copyright", sa.String(200), nullable=True))
    op.add_column("platform_settings", sa.Column("show_brand_panel_on_register", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("platform_settings", sa.Column("login_headline", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("login_subtext", sa.String(300), nullable=True))
    op.add_column("platform_settings", sa.Column("login_email_label", sa.String(50), nullable=True))
    op.add_column("platform_settings", sa.Column("login_email_placeholder", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("login_password_label", sa.String(50), nullable=True))
    op.add_column("platform_settings", sa.Column("login_password_placeholder", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("login_button_text", sa.String(50), nullable=True))
    op.add_column("platform_settings", sa.Column("login_footer_prompt", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("login_footer_link_text", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("register_org_headline", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("register_org_subtext", sa.String(300), nullable=True))
    op.add_column("platform_settings", sa.Column("register_org_button_text", sa.String(50), nullable=True))
    op.add_column("platform_settings", sa.Column("register_user_headline", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("register_user_subtext", sa.String(300), nullable=True))
    op.add_column("platform_settings", sa.Column("register_user_button_text", sa.String(50), nullable=True))
    op.add_column("platform_settings", sa.Column("register_footer_prompt", sa.String(100), nullable=True))
    op.add_column("platform_settings", sa.Column("register_footer_link_text", sa.String(100), nullable=True))


def downgrade() -> None:
    for col in [
        "register_footer_link_text", "register_footer_prompt", "register_user_button_text",
        "register_user_subtext", "register_user_headline", "register_org_button_text",
        "register_org_subtext", "register_org_headline", "login_footer_link_text",
        "login_footer_prompt", "login_button_text", "login_password_placeholder",
        "login_password_label", "login_email_placeholder", "login_email_label",
        "login_subtext", "login_headline", "show_brand_panel_on_register",
        "brand_copyright", "brand_features", "brand_tagline", "brand_panel_position",
        "brand_logo_key", "brand_name",
    ]:
        op.drop_column("platform_settings", col)
