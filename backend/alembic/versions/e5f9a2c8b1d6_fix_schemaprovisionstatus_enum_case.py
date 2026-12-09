"""fix schemaprovisionstatus enum case to match model

Revision ID: e5f9a2c8b1d6
Revises: c4d8e1f7a2b9
Create Date: 2026-12-09 00:00:00.000000

Same bug as 10a9e1ea7ce4 (orgpaymentstatus), same cause: c4d8e1f7a2b9
created the Postgres `schemaprovisionstatus` enum with lowercase labels
("pending", "ready", "failed"), but the SQLAlchemy model
(SchemaProvisionStatus, a str Enum) sends the Python enum member's
*name* — "PENDING", "READY", "FAILED" — not its `.value`, same as every
other enum column in this codebase. That mismatch surfaced as soon as
anything read `orgs.schema_status` back out (every existing org already
has 'pending' there, written by the column's own server_default at
add-column time), with
`LookupError: 'pending' is not among the defined enum values`.

`RENAME VALUE` relabels the existing Postgres enum value in place — any
row currently storing 'pending' reads as 'PENDING' the moment this
commits, no data to move or re-backfill.
"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e5f9a2c8b1d6'
down_revision: Union[str, None] = 'c4d8e1f7a2b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'pending' TO 'PENDING'")
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'ready' TO 'READY'")
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'failed' TO 'FAILED'")
    op.execute("ALTER TABLE orgs ALTER COLUMN schema_status SET DEFAULT 'PENDING'")


def downgrade() -> None:
    # Rename the labels back first — the column's default is still
    # 'PENDING' at this point, so setting it to 'pending' before the
    # label exists under that name fails the same way the original bug
    # did (invalid input value for enum schemaprovisionstatus: "pending").
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'PENDING' TO 'pending'")
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'READY' TO 'ready'")
    op.execute("ALTER TYPE schemaprovisionstatus RENAME VALUE 'FAILED' TO 'failed'")
    op.execute("ALTER TABLE orgs ALTER COLUMN schema_status SET DEFAULT 'pending'")
