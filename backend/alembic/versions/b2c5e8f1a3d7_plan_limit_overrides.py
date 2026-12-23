"""add per-plan user/course limit overrides to platform_settings

Revision ID: b2c5e8f1a3d7
Revises: a1d4f7b2e895
Create Date: 2026-12-23 14:40:00.000000

Lets a Super Admin override a plan's default seat/course quota from
Platform Settings' "Plan pricing" tab instead of the quota being a
hardcoded constant (PLAN_USER_LIMITS/PLAN_COURSE_LIMITS in
app/models/org.py). All eight new columns are nullable: NULL means "not
customized yet, use that constant" — see
app/services/plan_limits_service.py and PlatformSettings' own docstring
for the same null-vs-configured convention used elsewhere on this model.

platform_settings is a shared (not per-tenant) table — see
app/core/tenancy.py's SHARED_TABLES — so this runs once, not through
run_in_tenant_schemas.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'b2c5e8f1a3d7'
down_revision: Union[str, None] = 'a1d4f7b2e895'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = [
    "user_limit_free", "user_limit_starter", "user_limit_growth", "user_limit_enterprise",
    "course_limit_free", "course_limit_starter", "course_limit_growth", "course_limit_enterprise",
]


def upgrade() -> None:
    for col in _COLUMNS:
        op.add_column("platform_settings", sa.Column(col, sa.Integer(), nullable=True))


def downgrade() -> None:
    for col in _COLUMNS:
        op.drop_column("platform_settings", col)
