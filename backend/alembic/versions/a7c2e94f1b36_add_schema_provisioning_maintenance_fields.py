"""Add schema-provisioning maintenance fields and PROVISIONING status

Adds support for the Super Admin "Create schema" one-click action
(app/services/tenant_schema_service.py, orgs.py's provision_org_schema):
a new SchemaProvisionStatus.PROVISIONING value for while it's running,
and two columns that remember what Org.status/suspension_reason were
right before that action suspended the org for the duration, so it can
restore exactly that afterward instead of guessing ACTIVE.

Revision ID: a7c2e94f1b36
Revises: e5f9a2c8b1d6
Create Date: 2026-12-09

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "a7c2e94f1b36"
down_revision = "e5f9a2c8b1d6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Postgres requires a NEW enum value to be committed before it can be
    # referenced by any DML/DDL in the same session — ALTER TYPE ... ADD
    # VALUE can't run in the same transaction as something that uses it.
    # It's safe inside its OWN transaction (Postgres 12+, which this
    # project already requires), so this migration does nothing else.
    op.execute("ALTER TYPE schemaprovisionstatus ADD VALUE IF NOT EXISTS 'PROVISIONING'")

    op.add_column(
        "orgs",
        sa.Column(
            "schema_provisioning_prior_status",
            postgresql.ENUM("ACTIVE", "TRIAL", "SUSPENDED", name="orgstatus", create_type=False),
            nullable=True,
        ),
    )
    op.add_column("orgs", sa.Column("schema_provisioning_prior_suspension_reason", sa.String(length=30), nullable=True))


def downgrade() -> None:
    op.drop_column("orgs", "schema_provisioning_prior_suspension_reason")
    op.drop_column("orgs", "schema_provisioning_prior_status")
    # Postgres can't drop a single enum value directly — rebuilding the
    # type (same approach as the project's existing enum-fix migrations
    # would need) is overkill for a downgrade path that's realistically
    # never used in production; left as PROVISIONING existing-but-unused
    # is harmless on its own.
