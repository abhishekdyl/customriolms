"""Schema-per-tenant support — see the "Schema-per-Tenant Migration Plan"
doc for the full design. This module is the one place that knows which
tables are shared (one copy, in the `public` schema) versus per-tenant
(one copy per org, in that org's own `org_<slug>` schema), and how to
point a session at the right tenant schema for the rest of a request.

Nothing in this file changes how any model is declared or how any
existing query is written — every model still inherits the one shared
`Base`, every existing `WHERE org_id = ...` filter still runs unchanged.
What changes is which physical table a bare, unqualified table name
(`courses`, `users`, ...) resolves to, which Postgres decides per
session from `search_path` — see `set_tenant_schema` below.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from app.models.org import Org

# Tables that stay as ONE shared copy in `public`, never duplicated per
# org — either because they're about orgs rather than owned BY one
# (orgs itself, platform_settings, billing/usage tracking), or because
# a Super Admin legitimately needs to see every org's rows at once
# (support_tickets, by design — see its own docstring). Every other
# table in Base.metadata is a per-tenant table, created once inside
# every org's own schema by the provisioning step (see
# app/core/multi_schema.py) — there's deliberately no separate "allow
# list" to maintain for those; a new per-tenant table just needs to NOT
# be added here.
SHARED_TABLES: frozenset[str] = frozenset({
    "orgs",
    "platform_settings",
    "platform_smtp_settings",
    "org_payments",
    "org_request_stats",
    "app_activity_days",
    "support_tickets",
    "support_ticket_messages",
    # "users" is shared, not per-tenant, deliberately — this is the one
    # real deviation from "org-owned data moves per-tenant" and the
    # reason: login, forgot-password, reset-password and accept-invite
    # (app/api/v1/auth.py, users.py) all look a user up by a GLOBALLY
    # unique email/username/reset_token_hash/invite_token with NO org in
    # the request at all (login doesn't even take an org slug — the org
    # is discovered FROM the user row, after finding them). email and
    # username both have a global UNIQUE constraint today (one email can
    # only ever belong to one org, platform-wide) — moving `users`
    # per-tenant would mean that global lookup can't know which schema
    # to search before it has found the user, which is the very thing
    # it's trying to do. Keeping `users` shared (with org_id, exactly as
    # today) is what keeps all four of those flows working with zero
    # code changes. See the plan doc's "Target architecture" section for
    # the full reasoning and trade-off (user PII is the one table NOT
    # schema-isolated under this design).
    "users",
    # Same shape of problem: certificate verification (GET
    # /certificates/verify/{code}, app/api/v1/certificates.py) looks a
    # certificate up by its own globally-unique share code with no org
    # in the URL at all — the whole point of a certificate's public
    # share link/QR code. cert_templates (the admin-configured template
    # an org designs) is NOT this table and stays per-tenant as planned
    # — only the issued `certificates` themselves are shared.
    "certificates",
    # Alembic's own per-schema version-tracking table — lives in every
    # schema including public, stamped separately by the provisioning
    # script (see app/core/multi_schema.py) — excluded from the
    # per-tenant table set the same way, so it's never treated as
    # something to "move" into a tenant schema.
    "alembic_version",
})


def is_shared_table(table_name: str) -> bool:
    return table_name in SHARED_TABLES


async def set_tenant_schema(db: AsyncSession, schema_name: str) -> None:
    """Points this session's `search_path` at one org's schema (with
    `public` second, so shared tables stay reachable in the same
    queries). Must run before ANY query on this session that touches a
    per-tenant table, and should run close to the start of request
    handling — see app/api/deps.py's _validate_token, the one place
    almost every authenticated request already passes through.

    Postgres identifiers can't be parameterized with a placeholder the
    way a value can, so the schema name is quoted and inlined directly —
    safe ONLY because schema_name always comes from Org.schema_name (set
    once, by our own provisioning code from a slug we already validate
    elsewhere), never from raw user input at request time.
    """
    await db.execute(text(f'SET search_path TO "{schema_name}", public'))


async def set_tenant_schema_for_org(db: AsyncSession, org: "Org") -> None:
    """The one call almost every org-scoped code path should actually
    use (app/api/deps.py's _validate_token, the public landing-page
    endpoint, and similar) — wraps set_tenant_schema with the READY
    check every call site would otherwise have to repeat: an org still
    at PENDING or FAILED (every org, until it's individually migrated —
    see the rollout plan) is deliberately left on `public`, so it keeps
    working exactly as it does today on the old shared-table path. Never
    raises — a half-migrated or misconfigured org falls back to public
    rather than breaking the request outright; `schema_status` is what
    Super Admin tooling watches to catch that instead."""
    # Local import — app.models.org imports app.core.database (for
    # Base), and this module is imported from app.api.deps very early;
    # importing Org at module scope here risks a circular import through
    # that chain. TYPE_CHECKING above keeps the type hint without paying
    # that cost at runtime.
    from app.models.org import SchemaProvisionStatus

    if org.schema_status == SchemaProvisionStatus.READY and org.schema_name:
        await set_tenant_schema(db, org.schema_name)


async def reset_schema_to_public(db: AsyncSession) -> None:
    """Explicit opposite of set_tenant_schema — used for Super Admin /
    cross-org requests, and defensively at the top of any code path that
    might reuse a session across more than one org (there isn't one
    today; this exists so there's an obvious, named thing to call if
    that ever changes, instead of a bare SQL string copied around)."""
    await db.execute(text("SET search_path TO public"))
