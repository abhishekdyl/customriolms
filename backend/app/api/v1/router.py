from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.teams import router as teams_router
from app.api.v1.users import router as users_router
from app.api.v1.categories import router as categories_router
from app.api.v1.course_groups import router as course_groups_router
from app.api.v1.courses import router as courses_router
from app.api.v1.skills import router as skills_router
from app.api.v1.badges import router as badges_router
from app.api.v1.certificates import router as certificates_router
from app.api.v1.orgs import router as orgs_router
from app.api.v1.org_branding import router as org_branding_router
from app.api.v1.live_classes import router as live_classes_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.platform_smtp import router as platform_smtp_router
from app.api.v1.learn import router as learn_router
from app.api.v1.question_banks import router as question_banks_router
from app.api.v1.files import router as files_router
from app.api.v1.profile_fields import router as profile_fields_router
from app.api.v1.course_fields import router as course_fields_router
from app.api.v1.audit_log import router as audit_log_router
from app.api.v1.reports import router as reports_router
from app.api.v1.admin_reports import router as admin_reports_router
from app.api.v1.assessment_attempts import assignment_attempts_router, router as assessment_attempts_router
from app.api.v1.assessments import assignments_router as assessment_assignments_router, router as assessments_router
from app.api.v1.custom_roles import router as custom_roles_router
from app.api.v1.billing import router as billing_router
from app.api.v1.point_rules import router as point_rules_router
from app.api.v1.point_levels import router as point_levels_router
from app.api.v1.support_tickets import router as support_tickets_router
from app.api.v1.usage_monitoring import router as usage_monitoring_router
from app.api.v1.landing_page import router as landing_page_router
from app.api.v1.ui_strings import router as ui_strings_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(teams_router)
api_router.include_router(users_router)
api_router.include_router(categories_router)
api_router.include_router(course_groups_router)
api_router.include_router(courses_router)
api_router.include_router(skills_router)
api_router.include_router(badges_router)
api_router.include_router(certificates_router)
api_router.include_router(orgs_router)
api_router.include_router(org_branding_router)
api_router.include_router(notifications_router)
api_router.include_router(platform_smtp_router)
api_router.include_router(learn_router)
api_router.include_router(question_banks_router)
api_router.include_router(files_router)
api_router.include_router(profile_fields_router)
api_router.include_router(course_fields_router)
api_router.include_router(audit_log_router)
api_router.include_router(reports_router)
api_router.include_router(admin_reports_router)
api_router.include_router(assessments_router)
# assignment_attempts_router MUST be included before
# assessment_assignments_router — both mount at the same
# /api/v1/assessment-assignments prefix, and assignment_attempts_router
# now also declares a literal "/mine" (Phase 5's list_my_assignments) that
# would otherwise be shadowed by assessment_assignments_router's bare
# GET "/{assignment_id}" (Starlette tries routes in registration order
# across the whole app, not per-router, for two routes sharing a prefix;
# "mine" failing UUID validation there would 422 before ever reaching
# "/mine"'s own handler). See assessment_attempts.py's own route-ordering
# comment for the equivalent, already-handled case within one router.
api_router.include_router(assignment_attempts_router)
api_router.include_router(assessment_assignments_router)
api_router.include_router(assessment_attempts_router)

api_router.include_router(custom_roles_router)
api_router.include_router(billing_router)
api_router.include_router(point_rules_router)
api_router.include_router(point_levels_router)
api_router.include_router(live_classes_router)
api_router.include_router(support_tickets_router)
api_router.include_router(usage_monitoring_router)
api_router.include_router(landing_page_router)
api_router.include_router(ui_strings_router)

# As each module is built, its router is added here — main.py never
# changes again after this point, which keeps that file stable.
