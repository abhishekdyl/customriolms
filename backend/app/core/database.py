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


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
