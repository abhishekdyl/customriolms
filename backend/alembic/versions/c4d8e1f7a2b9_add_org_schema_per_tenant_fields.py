"""add org schema-per-tenant fields

Revision ID: c4d8e1f7a2b9
Revises: b1c2d3e4f5a6
Create Date: 2026-12-08 00:00:00.000000

Phase 1 of the schema-per-tenant migration (see the "Schema-per-Tenant
Migration Plan" doc) — just the two new columns on `orgs` that
app.core.tenancy's schema-switching reads, no data moved yet and no
behavior change for any existing org (every org starts PENDING, which
keeps it on the old shared-table/public-schema path exactly as today).

schema_name is nullable/unique: set once, by the (separate, not-yet-
written) provisioning step for an org, to its own Postgres schema name.
schema_status defaults to PENDING for every existing + new row.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'c4d8e1f7a2b9'
down_revision: Union[str, None] = 'b1c2d3e4f5a6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    postgresql.ENUM("pending", "ready", "failed", name="schemaprovisionstatus").create(op.get_bind(), checkfirst=True)
    op.add_column("orgs", sa.Column("schema_name", sa.String(100), nullable=True))
    op.create_unique_constraint("uq_orgs_schema_name", "orgs", ["schema_name"])
    op.add_column(
        "orgs",
        sa.Column(
            "schema_status",
            postgresql.ENUM("pending", "ready", "failed", name="schemaprovisionstatus", create_type=False),
            nullable=False,
            server_default="pending",
        ),
    )


def downgrade() -> None:
    op.drop_column("orgs", "schema_status")
    op.drop_constraint("uq_orgs_schema_name", "orgs", type_="unique")
    op.drop_column("orgs", "schema_name")
    sa.Enum(name="schemaprovisionstatus").drop(op.get_bind())
