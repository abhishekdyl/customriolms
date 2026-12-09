"""Helpers for schema-per-tenant migrations (see the "Schema-per-Tenant
Migration Plan" doc's "Alembic migration strategy" section). This module
exists because of a real constraint that section had to work around:
the ~70 migration files already in this repo were all written assuming
one schema, with no idea some of their tables (the per-tenant ones)
will eventually live in N copies. Naively replaying that whole history
once per schema would recreate EVERY table — including shared ones like
`orgs` and `platform_settings` — inside every tenant schema too, which
is wrong; a per-tenant table's own CREATE TABLE is also not something
any single migration file knows how to run "into a new schema only,"
since none of them were written with that in mind.

Lives under app/core/, NOT alembic/, even though it's only ever used
from migrations and provisioning scripts — this repo's `alembic/`
directory has no __init__.py (it's the plain folder `alembic init`
generates), so it's never a real Python package of its own: any
`import alembic.something` anywhere in this codebase resolves to the
actually-installed `alembic` pip library, not this project's own
alembic/ folder, regardless of sys.path order (a regular installed
package always wins over a bare, __init__-less directory in CPython's
import resolution). A module meant to be imported as `project code`
has to live under `app/`, which has no such collision.

So, going forward:

- A brand-new tenant schema is never built by replaying migration
  history. It's built once, directly from the CURRENT SQLAlchemy model
  definitions for whichever tables app.core.tenancy doesn't call shared
  (create_tenant_schema_tables below) — a snapshot of what the
  per-tenant tables look like today, not a replay of how they got that
  way. The provisioning script that calls this then stamps that
  schema's own alembic_version row at today's migration head and only
  then flips Org.schema_status to READY — meaning "this schema is
  caught up as of right now, and ready to receive the next migration
  like any other."
- Every migration written FROM THIS POINT ON that changes a per-tenant
  table must loop over every existing tenant schema itself, inside its
  own upgrade()/downgrade(), using run_in_tenant_schemas below (import
  it as `from app.core.multi_schema import run_in_tenant_schemas` —
  works fine from a migration file, same as any other app.* import),
  and apply its DDL to each one in turn. The public alembic_version
  table (the only one that exists today, unchanged) is still what
  records that the migration ran — once, for all schemas together, as
  one step — so there's nothing new to track per schema after
  provisioning. A migration that only touches a shared table needs no
  change at all: it keeps running exactly once, against public, exactly
  as every migration does today.
"""
from __future__ import annotations

import importlib
import pkgutil
from collections.abc import Callable

from sqlalchemy import text
from sqlalchemy.engine import Connection

_models_imported = False


def ensure_all_models_imported() -> None:
    """Imports every module under app/models/ — needed before touching
    Base.metadata (it only knows about a table once that table's model
    module has actually been imported somewhere) or resolving a
    string-based relationship() argument (e.g. Org's relationship to
    "Team" — SQLAlchemy's class registry only has a name once that
    class's module has been imported). A hand-written list of module
    names here was tried first and is exactly the kind of thing that
    silently drifts the moment a new model file is added — this instead
    always matches whatever's actually in app/models/, including a
    future addition no one remembers to list anywhere. Safe to call more
    than once (each module only actually re-executes on its first
    import)."""
    global _models_imported
    if _models_imported:
        return
    import app.models as _models_pkg

    for _, module_name, _ in pkgutil.iter_modules(_models_pkg.__path__):
        importlib.import_module(f"app.models.{module_name}")
    _models_imported = True


def list_tenant_schemas(connection: Connection) -> list[str]:
    """Every org's own schema provisioned so far — READY or not (a
    FAILED or still-provisioning org's schema should still be kept up
    to date by future migrations, so it's actually usable once
    provisioning is retried or fixed). Queries `public.orgs` explicitly
    (not a bare `orgs`) so this is correct no matter what search_path
    the connection happens to have when it's called.
    """
    rows = connection.execute(
        text("SELECT schema_name FROM public.orgs WHERE schema_name IS NOT NULL ORDER BY schema_name")
    ).fetchall()
    return [r[0] for r in rows]


def run_in_tenant_schemas(connection: Connection, fn: Callable[[], None]) -> None:
    """Runs fn() once per tenant schema, with search_path pointed at
    that schema (+ public, so the migration's DDL can still reference a
    shared table's column, e.g. a FK) for the duration of each call —
    meant to be called from inside a migration's upgrade()/downgrade()
    around its op.* calls. Always leaves search_path back on plain
    public afterwards, even if fn raises, so a failed migration doesn't
    leave a later, unrelated query running against the wrong schema."""
    try:
        for schema in list_tenant_schemas(connection):
            connection.execute(text(f'SET search_path TO "{schema}", public'))
            fn()
    finally:
        connection.execute(text("SET search_path TO public"))


def create_tenant_schema_tables(connection: Connection, schema_name: str) -> None:
    """One-time provisioning step: creates every per-tenant table (see
    app.core.tenancy.SHARED_TABLES — everything in Base.metadata that
    ISN'T in that set) inside schema_name, from the CURRENT SQLAlchemy
    model definitions — not by replaying migration history (see this
    module's docstring for why). Assumes schema_name's own `CREATE
    SCHEMA` has already run and it's empty. Doesn't touch
    alembic_version or Org.schema_status — stamping the version table
    and flipping schema_status are the provisioning script's job, done
    only after this returns successfully.
    """
    # Local imports — app.core.database/app.core.tenancy pull in the full
    # app.models package; importing them at module scope here would make
    # every caller of this module pay that cost even when it never calls
    # this particular function.
    from app.core.database import Base
    from app.core.tenancy import is_shared_table

    from sqlalchemy.dialects.postgresql import ENUM as PGEnum

    ensure_all_models_imported()
    connection.execute(text(f'SET search_path TO "{schema_name}", public'))
    try:
        tenant_tables = [table for name, table in Base.metadata.tables.items() if not is_shared_table(name)]

        # Every custom Postgres ENUM type (OrgStatus, BadgeCriteria, ...)
        # already exists in public — created there by this app's normal
        # migration history, same as every table. Left alone, create_all()
        # tries to CREATE TYPE each one again for this schema regardless,
        # and since search_path puts schema_name first, Postgres creates a
        # SECOND, schema-scoped type with the same labels but a different
        # identity — "org_test2.badgecriteria" is not the same type as
        # "badgecriteria" (= public.badgecriteria) as far as Postgres is
        # concerned, so a column typed with the new one rejects a value
        # copied in from public's (DatatypeMismatchError), even though the
        # labels are identical.
        #
        # Setting create_type=False on each column's own Enum instance
        # (tried first) does NOT reliably stop this: the generic
        # sqlalchemy.Enum columns declared throughout app/models/ get
        # adapted into a dialect-specific postgresql.ENUM via
        # dialect_impl(), and that adapted copy doesn't necessarily carry
        # forward an attribute mutated on the original object afterward.
        # Patching the CREATE-issuing method directly, on the class every
        # one of those adapted copies shares, is what actually guarantees
        # no CREATE TYPE is ever emitted here — so the column instead
        # resolves the bare type name through search_path at CREATE TABLE
        # time and binds to the one type that already exists, in public.
        original_enum_create = PGEnum.create
        PGEnum.create = lambda self, bind=None, checkfirst=True: None
        try:
            # checkfirst=False is load-bearing, not an optimization: every
            # Table object here has schema=None (none of these models set
            # an explicit schema — they rely entirely on search_path), so
            # with the default checkfirst=True, SQLAlchemy's
            # has_table(schema=None) check resolves against Postgres's
            # current_schemas(), which at this point is
            # ("schema_name", "public") — and since every one of these
            # tables ALREADY exists in public (that's the whole system
            # today), checkfirst reports "already exists" for all of them
            # and create_all silently creates NOTHING in schema_name. Safe
            # to skip the check entirely here: schema_name is guaranteed
            # freshly created and empty by the caller (either just
            # CREATEd, or this function would only be reached for an org
            # still at PENDING, never re-run against an already-
            # provisioned schema).
            Base.metadata.create_all(bind=connection, tables=tenant_tables, checkfirst=False)
        finally:
            PGEnum.create = original_enum_create
    finally:
        connection.execute(text("SET search_path TO public"))
