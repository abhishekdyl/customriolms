"""referral program

Revision ID: 8908f4149aea
Revises: 247b9372f91d
Create Date: 2026-12-21

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "8908f4149aea"
down_revision = "247b9372f91d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orgs", sa.Column("referral_points", sa.Integer(), nullable=False, server_default="0"))

    op.add_column("users", sa.Column("referral_code", sa.String(length=16), nullable=True))
    op.create_index("ix_users_referral_code", "users", ["referral_code"], unique=True)
    op.add_column("users", sa.Column("referred_by_user_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_users_referred_by_user_id", "users", "users", ["referred_by_user_id"], ["id"],
    )

    op.create_table(
        "referral_awards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("orgs.id"), nullable=False),
        sa.Column("referrer_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("referred_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False, unique=True),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_referral_awards_org_id", "referral_awards", ["org_id"])
    op.create_index("ix_referral_awards_referrer_user_id", "referral_awards", ["referrer_user_id"])


def downgrade() -> None:
    op.drop_index("ix_referral_awards_referrer_user_id", table_name="referral_awards")
    op.drop_index("ix_referral_awards_org_id", table_name="referral_awards")
    op.drop_table("referral_awards")

    op.drop_constraint("fk_users_referred_by_user_id", "users", type_="foreignkey")
    op.drop_column("users", "referred_by_user_id")
    op.drop_index("ix_users_referral_code", table_name="users")
    op.drop_column("users", "referral_code")

    op.drop_column("orgs", "referral_points")
