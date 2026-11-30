"""Profile fields unification — company_country, User.pincode, drop companyname

Revision ID: e9f0a1b2c3d4
Revises: d8e9f0a1b2c3
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "e9f0a1b2c3d4"
down_revision = "d8e9f0a1b2c3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("platform_settings", sa.Column("company_country", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("pincode", sa.String(length=20), nullable=True))
    op.drop_column("users", "companyname")


def downgrade() -> None:
    op.add_column("users", sa.Column("companyname", sa.String(length=200), nullable=True))
    op.drop_column("users", "pincode")
    op.drop_column("platform_settings", "company_country")
