"""The registry of UI strings this app's own get_string()-equivalent
resolves — main nav labels, page headings, section headings, and
buttons ONLY, never minor/incidental copy (tooltips, hint text, error
messages, etc.) — that line was drawn deliberately in the conversation
that designed this, to keep the override surface small and reviewable.

Three layers now sit on top of this registry (see resolve_ui_strings
below and app/core/lang/ for the middle one):
  1. UI_STRING_DEFAULTS (this file) — the English string, always
     present for every key, the final fallback.
  2. app/core/lang/<code>.py — a base translation for a whole language,
     Moodle's own lang/<code>/*.php in spirit: one file per language,
     covering every key in this registry. Only a few languages have one
     so far (see app/core/lang/__init__.py); every other language falls
     straight back to English until it does.
  3. Org.ui_string_overrides ("Language customisation" on the Org
     Settings page) — one org's own per-key, per-language override,
     checked first and winning over both of the above when set.

Extending coverage to more pages/buttons is adding entries here plus
swapping the matching hardcoded JSX string for a useUIString(key) call
— no backend/API change needed for that. Adding a new language's base
translation is writing app/core/lang/<code>.py — see that package's
docstring.

Keep IDENTICAL to frontend/lib/ui-strings.ts — same deliberate
Python/TypeScript duplication as core/countries.py and core/languages.py
(the registry is a fixed constant, not worth an endpoint of its own to
fetch it — only the resolved strings are fetched over the network, via
GET /api/v1/orgs/me/ui-strings and GET /api/v1/orgs/ui-strings/resolved).
The per-language base translations (app/core/lang/) are NOT duplicated
to the frontend — they're resolved server-side only, same as an org's
own overrides.
"""
from dataclasses import dataclass

from app.core.lang import BASE_TRANSLATIONS


@dataclass(frozen=True)
class UIString:
    key: str
    section: str  # groups the org admin's edit screen, e.g. "Navigation"
    default: str  # English text — resolve() in api/v1/ui_strings.py falls back to this when the org has no override for a language


UI_STRINGS: list[UIString] = [
    # Main navigation — Org Admin / Team Lead / custom-role sidebar
    # (components/shell/sidebar.tsx). A single key here can resolve a
    # label in more than one place at once when the hardcoded English
    # text is identical (e.g. nav.recognition also drives the
    # Recognition page's own Topbar title) — see each page-heading
    # comment below for which key it reuses rather than duplicating.
    UIString("nav.dashboard", "Navigation", "Dashboard"),
    UIString("nav.my_team", "Navigation", "My Team"),
    UIString("nav.teams", "Navigation", "Teams"),
    UIString("nav.courses", "Navigation", "Courses"),
    UIString("nav.question_banks", "Navigation", "Question Banks"),
    UIString("nav.users", "Navigation", "Users & Access"),
    UIString("nav.recognition", "Navigation", "Recognition"),
    UIString("nav.reports", "Navigation", "Reports"),
    UIString("nav.notifications", "Navigation", "Notifications"),
    UIString("nav.live_classes", "Navigation", "Live Classes"),
    UIString("nav.audit_log", "Navigation", "Audit Log"),
    UIString("nav.roles", "Navigation", "Roles"),
    UIString("nav.billing", "Navigation", "Billing"),
    UIString("nav.support", "Navigation", "Support"),
    UIString("nav.landing_page", "Navigation", "Landing Page"),
    UIString("nav.org_settings", "Navigation", "Org Settings"),
    # Learner's own left-rail/bottom-tab navigation
    # (components/learner/learner-nav.tsx) — a separate component from
    # the admin-side sidebar above, so its own keys even where the text
    # happens to match (learner_nav.my_courses also drives that page's
    # own Topbar title and the learner course page's "Modules" tab is a
    # different thing — see learn.tab_modules below).
    UIString("learner_nav.home", "Learner navigation", "Home"),
    UIString("learner_nav.my_courses", "Learner navigation", "My Courses"),
    UIString("learner_nav.calendar", "Learner navigation", "Calendar"),
    UIString("learner_nav.progress", "Learner navigation", "Progress"),
    UIString("learner_nav.payments", "Learner navigation", "Payments"),
    UIString("learner_nav.profile", "Learner navigation", "Profile"),
    # Page headings that don't already match a nav label 1:1 (every
    # other page heading reuses its nav.* / learner_nav.* key directly —
    # see the frontend call sites).
    UIString("page.org_dashboard", "Page headings", "Organization dashboard"),
    UIString("page.reports_analytics", "Page headings", "Reports & Analytics"),
    # The explanatory paragraph directly under a page's own heading —
    # same "page" scope as the headings above, not the Course view's
    # minor copy, so these stay to the handful of pages that actually
    # have one fixed subtitle paragraph (several pages, e.g. Teams/Users,
    # have no such paragraph at all and are left alone).
    UIString(
        "page.reports_description", "Page descriptions",
        "How the org is actually doing — completion, grades and certificates, computed live from course and quiz "
        "data. A Team Lead sees every team they manage here (by default every team in the org).",
    ),
    UIString(
        "page.audit_log_description", "Page descriptions",
        "Who changed a course, graded an attempt, or edited a user's role — every admin-meaningful write in this "
        "org, newest first. Written automatically; nothing here can be edited or deleted.",
    ),
    UIString(
        "page.question_banks_description", "Page descriptions",
        "Reusable pools of quiz questions — build once, import into any quiz module across any course.",
    ),
    UIString(
        "page.billing_description", "Page descriptions",
        "Your organization's subscription payments to Riosmart — every checkout attempt, newest first. A GST "
        "invoice is emailed automatically as soon as a payment is confirmed, and you can re-download any of them "
        "here any time.",
    ),
    UIString(
        "page.roles_description", "Page descriptions",
        "Define custom roles with exactly the capabilities they need. Super Admin and Org Admin always have "
        "every capability and can't be changed; Team Lead and Learner's own capabilities can be customized below.",
    ),
    # Learner course view — tabs and buttons (ties into the mlang work:
    # same page, same questions, now also independently renameable)
    UIString("learn.tab_modules", "Course view", "Modules"),
    UIString("learn.tab_quiz", "Course view", "Quiz"),
    UIString("learn.submit_quiz_button", "Course view", "Submit quiz"),
    UIString("learn.mark_complete_button", "Course view", "Mark complete"),
    # Org Admin's own course-management page's stat tiles (Course tab)
    # and Settings-tab section headers.
    UIString("course.stat_modules", "Course management", "Modules"),
    UIString("course.stat_enrolled_learners", "Course management", "Enrolled learners"),
    UIString("course.stat_avg_progress", "Course management", "Avg. progress"),
    UIString("course.settings_section_details", "Course management", "Course details"),
    UIString("course.settings_section_cover_image", "Course management", "Cover image"),
    UIString("course.settings_section_dates", "Course management", "Open / close dates"),
    UIString("course.completion_rules_heading", "Course management", "Course completion rules"),
    UIString("course.groups_heading", "Course management", "Groups / cohorts"),
    UIString("course.enrolment_methods_heading", "Course management", "Enrolment methods"),
    UIString("course.gradebook_heading", "Course management", "Gradebook"),
    UIString("course.module_completion_heading", "Course management", "Module completion"),
    UIString("course.quiz_grading_heading", "Course management", "Quiz & video-question grading"),
    UIString("course.change_log_heading", "Course management", "Change log"),
    UIString("course.completes_when_heading", "Course management", "Course completes when…"),
    UIString("course.final_step_certificate_heading", "Course management", "Final step — certificate (optional)"),
    UIString("course.copy_move_heading", "Course management", "Copy / move this course"),
    UIString("course.add_module_button", "Course management", "Add module"),
    # Org Admin's own course-management page
    # (app/[org]/(dashboard)/courses/[id]/page.tsx) — its 8 tabs.
    UIString("course.tab_course", "Course management", "Course"),
    UIString("course.tab_settings", "Course management", "Settings"),
    UIString("course.tab_participants", "Course management", "Participants"),
    UIString("course.tab_grades", "Course management", "Grades"),
    UIString("course.tab_announcements", "Course management", "Announcements"),
    UIString("course.tab_reviews", "Course management", "Reviews"),
    UIString("course.tab_activity", "Course management", "Activity"),
    UIString("course.tab_more", "Course management", "More"),
    # Org Admin's "preview as a learner" page
    # (.../courses/[id]/preview/page.tsx) — reuses learn.tab_modules/
    # learn.tab_quiz/course.tab_reviews for its matching tabs (identical
    # English text); only "AI summary" is unique to this page.
    UIString("course_preview.tab_summary", "Course preview", "AI summary"),
    # Notifications page tabs (components/shell/notifications/*)
    UIString("notifications.tab_smtp", "Notifications tabs", "Email delivery"),
    UIString("notifications.tab_templates", "Notifications tabs", "Templates"),
    UIString("notifications.tab_rules", "Notifications tabs", "Reminder rules"),
    UIString("notifications.tab_log", "Notifications tabs", "Sent mail log"),
    UIString("notifications.tab_whatsapp", "Notifications tabs", "WhatsApp"),
    UIString("notifications.tab_whatsapp_log", "Notifications tabs", "WhatsApp log"),
    # Recognition page tabs (components/shell/recognition/*)
    UIString("recognition.tab_skills", "Recognition tabs", "Skills"),
    UIString("recognition.tab_badges", "Recognition tabs", "Badges"),
    UIString("recognition.tab_certificates", "Recognition tabs", "Certificates"),
    UIString("recognition.tab_leaderboard", "Recognition tabs", "Leaderboard"),
    UIString("recognition.tab_gaps", "Recognition tabs", "Gap analysis"),
    # Org Settings page's own card headings
    # (app/[org]/(dashboard)/settings/page.tsx)
    UIString("settings.billing_details", "Org Settings", "Billing details"),
    UIString("settings.razorpay_gateway", "Org Settings", "Payment gateway (Razorpay)"),
    UIString("settings.language_customisation", "Org Settings", "Language customisation"),
    UIString("settings.live_classes_heading", "Org Settings", "Live Classes (BigBlueButton / Zoom)"),
    UIString("settings.bigbluebutton_heading", "Org Settings", "BigBlueButton"),
    UIString("settings.zoom_heading", "Org Settings", "Zoom (Server-to-Server OAuth app)"),
    UIString("settings.danger_zone", "Org Settings", "Danger zone"),
    # Users & Access page (app/[org]/(dashboard)/users/page.tsx)
    UIString("users.create_user_heading", "Users & Access", "Create a user"),
    UIString("users.qr_scan_heading", "Users & Access", "Scan to join"),
    UIString("users.all_users_label", "Users & Access", "All users"),
    UIString("users.active_label", "Users & Access", "active"),
]

UI_STRING_DEFAULTS: dict[str, str] = {s.key: s.default for s in UI_STRINGS}


def resolve_ui_strings(overrides: dict, lang: str) -> dict[str, str]:
    """key -> this org's text for `lang`. Three layers, most to least
    specific — see this module's docstring: (1) this org's own per-key
    Language Customisation override for `lang`, (2) app/core/lang/'s
    base translation for `lang` if one exists, (3) the registry's own
    English default."""
    lang_overrides = (overrides or {}).get(lang) or {}
    base = BASE_TRANSLATIONS.get(lang, {})
    return {
        key: lang_overrides.get(key) or base.get(key) or default
        for key, default in UI_STRING_DEFAULTS.items()
    }
