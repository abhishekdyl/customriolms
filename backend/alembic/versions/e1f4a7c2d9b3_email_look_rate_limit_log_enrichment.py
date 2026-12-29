"""org brand_color, email Look/rate-limit settings, template greeting/
button fields, email log recipient-name/kind enrichment

Revision ID: e1f4a7c2d9b3
Revises: d7a1f3c8b9e2
Create Date: 2026-12-29 12:00:00.000000

Four independent additions bundled into one migration since they all
ship together as one feature pass (the Notifications area rebuild):

- orgs.brand_color (shared table — public schema only) — the hex color
  an org's own outbound emails are now styled with (see Org model's
  docstring and notification_service's HTML-email renderer).
- org_smtp_settings gains rate_limit_per_hour, email_look, closing_lines
  — the "Sending" tab's rate limit, and the "Look" tab's chosen layout
  style + closing-lines text.
- notification_templates gains greeting/button_label/below_button_text/
  look_override — splitting what used to be one freeform `body` blob
  into the structured fields the new template editor's Subject/
  Greeting/Text/Button/Look UI edits separately. Existing rows keep
  their old `body` as-is (not rewritten here — see notification_
  service's DEFAULT_TEMPLATES comment for why a one-time duplicate
  greeting line in already-seeded orgs' templates is an acceptable,
  self-correctable gap rather than a fragile regex-based data migration).
- email_logs gains to_name/kind — "who" (a name, not just an address)
  and "what this was" (a short label like "Password reset"/"Reminder"),
  both optional/best-effort (default ''), for the Email log page's To
  and Email columns.

org_smtp_settings, notification_templates and email_logs are all
per-tenant tables (not in app.core.tenancy.SHARED_TABLES), so those three
run against public.* (the shared/not-yet-provisioned path) plus every
already-provisioned org schema, same pattern as
d7a1f3c8b9e2_category_hierarchy_team_description.py. orgs itself is
shared, so that one column is public-schema-only.
"""
from alembic import op
from sqlalchemy import text

from app.core.multi_schema import run_in_tenant_schemas

revision = "e1f4a7c2d9b3"
down_revision = "d7a1f3c8b9e2"
branch_labels = None
depends_on = None

_PUBLIC_ONLY_UP = [
    "ALTER TABLE orgs ADD COLUMN brand_color VARCHAR(7) NOT NULL DEFAULT '#14142B'",
]
_PUBLIC_ONLY_DOWN = [
    "ALTER TABLE orgs DROP COLUMN brand_color",
]

_TENANT_UP = [
    "ALTER TABLE org_smtp_settings ADD COLUMN rate_limit_per_hour INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE org_smtp_settings ADD COLUMN email_look VARCHAR(10) NOT NULL DEFAULT 'banner'",
    "ALTER TABLE org_smtp_settings ADD COLUMN closing_lines TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE notification_templates ADD COLUMN greeting VARCHAR(300) NOT NULL DEFAULT 'Hi {{learner_name}},'",
    "ALTER TABLE notification_templates ADD COLUMN button_label VARCHAR(100) NOT NULL DEFAULT ''",
    "ALTER TABLE notification_templates ADD COLUMN below_button_text VARCHAR(300) NOT NULL DEFAULT ''",
    "ALTER TABLE notification_templates ADD COLUMN look_override VARCHAR(10)",
    "ALTER TABLE email_logs ADD COLUMN to_name VARCHAR(200) NOT NULL DEFAULT ''",
    "ALTER TABLE email_logs ADD COLUMN kind VARCHAR(60) NOT NULL DEFAULT ''",
]
_TENANT_DOWN = [
    "ALTER TABLE email_logs DROP COLUMN kind",
    "ALTER TABLE email_logs DROP COLUMN to_name",
    "ALTER TABLE notification_templates DROP COLUMN look_override",
    "ALTER TABLE notification_templates DROP COLUMN below_button_text",
    "ALTER TABLE notification_templates DROP COLUMN button_label",
    "ALTER TABLE notification_templates DROP COLUMN greeting",
    "ALTER TABLE org_smtp_settings DROP COLUMN closing_lines",
    "ALTER TABLE org_smtp_settings DROP COLUMN email_look",
    "ALTER TABLE org_smtp_settings DROP COLUMN rate_limit_per_hour",
]


def _run_all(connection, statements: list[str]) -> None:
    for stmt in statements:
        connection.execute(text(stmt))


def upgrade() -> None:
    connection = op.get_bind()
    _run_all(connection, _PUBLIC_ONLY_UP)
    _run_all(connection, _TENANT_UP)
    run_in_tenant_schemas(connection, lambda: _run_all(connection, _TENANT_UP))


def downgrade() -> None:
    connection = op.get_bind()
    run_in_tenant_schemas(connection, lambda: _run_all(connection, _TENANT_DOWN))
    _run_all(connection, _TENANT_DOWN)
    _run_all(connection, _PUBLIC_ONLY_DOWN)
