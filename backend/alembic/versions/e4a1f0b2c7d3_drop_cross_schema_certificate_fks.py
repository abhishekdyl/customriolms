"""drop cross-schema certificate FKs

`certificates` is a SHARED table (one copy, in `public` — see
app.core.tenancy.SHARED_TABLES's own comment: the public verification
page looks a certificate up by its own code with no org/schema in the
URL). `courses` and `cert_templates` are per-tenant tables — a fresh
copy created inside EVERY org's own schema by the provisioning step
(app/core/multi_schema.py), never duplicated into `public`.

certificates.course_id/template_id's FK constraints, from the very
first migration, were created back when everything still lived in one
schema — they point at `public.courses`/`public.cert_templates`. Since
multi-schema tenancy shipped, every row the app actually reads or
writes for those two tables goes through a request's own tenant
search_path, landing in that org's OWN schema, never in public. A real
FK constraint can only ever target ONE schema's copy of a table, so
these two were left permanently bound to the wrong (now essentially
unused) copy — making certificate issuance fail its course_id/
template_id FK check for any org with a provisioned schema (i.e.
nearly every org), 100% reproducibly, not as an occasional race.

`certificates_org_id_fkey`/`certificates_user_id_fkey` are untouched —
`orgs` and `users` are genuinely shared tables, so those two constraints
are correct as-is.

Revision ID: e4a1f0b2c7d3
Revises: 8908f4149aea
Create Date: 2026-12-22

"""
from alembic import op

# revision identifiers, used by Alembic.
revision = "e4a1f0b2c7d3"
down_revision = "8908f4149aea"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("certificates_course_id_fkey", "certificates", type_="foreignkey")
    op.drop_constraint("certificates_template_id_fkey", "certificates", type_="foreignkey")


def downgrade() -> None:
    op.create_foreign_key("certificates_course_id_fkey", "certificates", "courses", ["course_id"], ["id"])
    op.create_foreign_key("certificates_template_id_fkey", "certificates", "cert_templates", ["template_id"], ["id"])
