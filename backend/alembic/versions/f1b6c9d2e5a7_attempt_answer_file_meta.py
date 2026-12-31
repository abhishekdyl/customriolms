"""Assessment attempt answers — file_name + file_mimetype columns

A FILE_UPLOAD answer only ever stored file_key, a content-addressed
filedir/xx/yy/<sha256> path with no file extension on it. Serving that
key back out (app/api/v1/files.py) had nothing to guess a real
Content-Type from, so the browser always received
application/octet-stream and "Open" downloaded the file instead of
rendering it inline, same as "Download" — the bug this migration fixes
alongside the storage_service/files.py changes in the same commit.

Denormalizing the two fields onto the answer row itself (rather than
looking them up from the `files` ledger table per read) keeps
to_answer_out() a plain sync function with no extra query, and avoids
a whole family of tenant-schema-context questions a DB lookup from an
unauthenticated-adjacent code path would raise. Both nullable — existing
rows (uploaded before this column existed) just fall back to the old
guess-from-key behavior, same as any caller that doesn't pass ?mime.

PER-TENANT, same pattern as e9a4c2d7f1b8/d8f3a1c6e9b2 before it.

Revision ID: f1b6c9d2e5a7
Revises: e9a4c2d7f1b8
Create Date: 2026-12-31 17:10:00.000000
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "f1b6c9d2e5a7"
down_revision = "e9a4c2d7f1b8"
branch_labels = None
depends_on = None

_ADD_SQL = [
    "ALTER TABLE assessment_attempt_answers ADD COLUMN IF NOT EXISTS file_name VARCHAR(300)",
    "ALTER TABLE assessment_attempt_answers ADD COLUMN IF NOT EXISTS file_mimetype VARCHAR(150)",
]
_DROP_SQL = [
    "ALTER TABLE assessment_attempt_answers DROP COLUMN IF EXISTS file_mimetype",
    "ALTER TABLE assessment_attempt_answers DROP COLUMN IF EXISTS file_name",
]


def _add_columns(connection) -> None:
    for stmt in _ADD_SQL:
        connection.execute(text(stmt))


def _drop_columns(connection) -> None:
    for stmt in _DROP_SQL:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    _add_columns(connection)
    run_in_tenant_schemas(connection, lambda: _add_columns(connection))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: _drop_columns(connection))
    _drop_columns(connection)
