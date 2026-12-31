from sqlalchemy import Enum as _SAEnum
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

# statement_cache_size=0: asyncpg's own driver-level optimization, OFF
# of its own accord from anything in this codebase — asyncpg caches
# prepared statements client-side keyed by SQL text, assuming each
# cached statement can be re-used on the SAME physical Postgres backend
# connection it was prepared on. That's true for a direct connection,
# but NOT for Neon's "-pooler" connection string (PgBouncer in
# transaction-pooling mode): there, a backend connection is only bound
# to one client for the duration of ONE transaction — the very next
# transaction, even on what asyncpg still thinks is "the same
# connection", can get handed to a completely different backend process
# that's never seen that prepared statement, surfacing as intermittent
# "prepared statement ... does not exist" errors under load. This is a
# documented Neon/PgBouncer + asyncpg interaction, not specific to this
# app, and the fix is simply to turn the client-side cache off — a
# direct (non-pooled) connection is unaffected either way, so this is
# safe regardless of which kind of connection string DATABASE_URL is.
engine = create_async_engine(
    settings.DATABASE_URL, echo=settings.DEBUG, pool_pre_ping=True,
    connect_args={"statement_cache_size": 0},
)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    """Every model inherits this. Row-Level Security policies for org_id
    are applied via migrations, not here — see alembic/versions."""
    pass


def str_enum_column(enum_cls, *, length: int = 20):
    """A `str, enum.Enum` column stored as plain VARCHAR of the member's
    *value* (e.g. "draft"), not a native Postgres ENUM type.

    Plain `Mapped[SomeEnum] = mapped_column(...)` (no explicit type) is
    what most of this codebase uses, and SQLAlchemy infers a native
    Postgres ENUM for that, keyed by the member's *name* in UPPERCASE
    (e.g. "DRAFT") — see QuestionType/`questiontype`
    (4b7e9a2f1c83_question_banks_and_rich_questions.py, which
    explicitly runs `CREATE TYPE questiontype AS ENUM ('MCQ', ...)` to
    match). The assessment-feature tables (b3c7d1e9f4a6 onward) were
    instead migrated as plain `VARCHAR(20) DEFAULT 'draft'` raw SQL,
    with no matching Postgres ENUM type ever created — so the bare
    `Mapped[SomeEnum]` form 500s the moment a row is actually inserted,
    with `asyncpg.exceptions.UndefinedObjectError: type "..." does not
    exist`. Every enum column in app/models/assessment*.py must use
    this helper instead, so the column is rendered/bound as a plain
    VARCHAR of the member's lowercase value, matching what those
    migrations already created.
    """
    return _SAEnum(
        enum_cls,
        values_callable=lambda obj: [e.value for e in obj],
        native_enum=False,
        length=length,
    )


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
