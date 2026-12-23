"""Resolves a plan's user/course seat limits.

Every plan (FREE/the trial, STARTER, GROWTH, ENTERPRISE) has a hardcoded
default in app.models.org (PLAN_USER_LIMITS/PLAN_COURSE_LIMITS) — those
stay as the fallback. A Super Admin can now override either number per
plan from Platform Settings' "Plan pricing" tab (PlatformSettings'
user_limit_<plan>/course_limit_<plan> columns); a column left NULL means
"not customized yet", same null-vs-configured convention every other
customizable field on PlatformSettings follows (see that model's
docstring) — it is NOT how a plan says "unlimited courses" (Enterprise's
hardcoded default already covers that via None in PLAN_COURSE_LIMITS).

This needs to be centralized because a plan's limits are read in several
places that all have to agree: self-serve registration
(auth.py's register/google_register), Super Admin's manual
create_org/update_org/activate_license, and billing's own
get_pricing/verify_payment (the last of these is exactly what silently
left an upgraded org's course_limit stuck at its trial value — a plan
upgrade that doesn't also raise course_limit here would reproduce that
bug for any newly-customized plan too). Call get_user_limit/
get_course_limit with whatever PlatformSettings row you already have in
hand (None is fine — every caller already tolerates a missing settings
row elsewhere, same convention as _get_settings/get_pricing)."""
from app.models.org import PLAN_COURSE_LIMITS, PLAN_USER_LIMITS, OrgPlan
from app.models.platform_settings import PlatformSettings


def get_user_limit(settings_row: PlatformSettings | None, plan: OrgPlan) -> int:
    if settings_row is not None:
        custom = getattr(settings_row, f"user_limit_{plan.value}", None)
        if custom is not None:
            return custom
    return PLAN_USER_LIMITS[plan]


def get_course_limit(settings_row: PlatformSettings | None, plan: OrgPlan) -> int | None:
    if settings_row is not None:
        custom = getattr(settings_row, f"course_limit_{plan.value}", None)
        if custom is not None:
            return custom
    return PLAN_COURSE_LIMITS[plan]
