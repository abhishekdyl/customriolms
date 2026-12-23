import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.ext.asyncio import async_engine_from_config
from sqlalchemy import pool

from app.core.config import settings
from app.core.database import Base
# Import every model here so Alembic's autogenerate can see them
from app.models import org, team, team_membership, user, category, course, module, skill, badge, certificate, platform_settings, notification, module_progress, quiz_attempt, activity, question_bank, attempt_override, watch_progress, scorm_progress, audit_log, course_due_override, course_group, course_suspension, custom_role, org_payment, point_rule, point_level, course_enrolment_payment, course_announcement, support_ticket, org_request_stat, app_activity_day, landing_page, referral_award, coupon, course_coupon  # noqa: F401

config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline():
    context.configure(url=settings.DATABASE_URL, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online():
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        # Same reason as app/core/database.py's own engine: if
        # sqlalchemy.url points at Neon's "-pooler" connection string
        # (PgBouncer transaction-mode pooling), this ONE connection can
        # still get handed to a different backend process between
        # migrations (each migration = its own transaction) even though
        # NullPool means this script itself never pools/reuses it — so
        # asyncpg's own client-side prepared-statement cache needs to be
        # off here too, or a mid-run migration can hit a spurious
        # "prepared statement ... does not exist".
        connect_args={"statement_cache_size": 0},
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
