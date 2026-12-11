"""English base translation — see app/core/lang/__init__.py's docstring.
Included explicitly (even though it's identical to UI_STRING_DEFAULTS)
so the three shipped languages are structurally symmetric: en.py /
hi.py / bn.py, each a complete file, same as Moodle's own lang/en,
lang/hi, lang/bn folders."""

STRINGS: dict[str, str] = {
    # Navigation
    "nav.dashboard": "Dashboard",
    "nav.my_team": "My Team",
    "nav.teams": "Teams",
    "nav.courses": "Courses",
    "nav.question_banks": "Question Banks",
    "nav.users": "Users & Access",
    "nav.recognition": "Recognition",
    "nav.reports": "Reports",
    "nav.notifications": "Notifications",
    "nav.live_classes": "Live Classes",
    "nav.audit_log": "Audit Log",
    "nav.roles": "Roles",
    "nav.billing": "Billing",
    "nav.support": "Support",
    "nav.landing_page": "Landing Page",
    "nav.org_settings": "Org Settings",
    # Learner navigation
    "learner_nav.home": "Home",
    "learner_nav.my_courses": "My Courses",
    "learner_nav.calendar": "Calendar",
    "learner_nav.progress": "Progress",
    "learner_nav.payments": "Payments",
    "learner_nav.profile": "Profile",
    # Page headings
    "page.org_dashboard": "Organization dashboard",
    "page.reports_analytics": "Reports & Analytics",
    # Page descriptions
    "page.reports_description": (
        "How the org is actually doing — completion, grades and certificates, computed live from course and "
        "quiz data. A Team Lead sees every team they manage here (by default every team in the org)."
    ),
    "page.audit_log_description": (
        "Who changed a course, graded an attempt, or edited a user's role — every admin-meaningful write in "
        "this org, newest first. Written automatically; nothing here can be edited or deleted."
    ),
    "page.question_banks_description": (
        "Reusable pools of quiz questions — build once, import into any quiz module across any course."
    ),
    "page.billing_description": (
        "Your organization's subscription payments to Riosmart — every checkout attempt, newest first. A GST "
        "invoice is emailed automatically as soon as a payment is confirmed, and you can re-download any of "
        "them here any time."
    ),
    "page.roles_description": (
        "Define custom roles with exactly the capabilities they need. Super Admin and Org Admin always have "
        "every capability and can't be changed; Team Lead and Learner's own capabilities can be customized "
        "below."
    ),
    # Course view (learner)
    "learn.tab_modules": "Modules",
    "learn.tab_quiz": "Quiz",
    "learn.submit_quiz_button": "Submit quiz",
    "learn.mark_complete_button": "Mark complete",
    # Course management (org admin)
    "course.stat_modules": "Modules",
    "course.stat_enrolled_learners": "Enrolled learners",
    "course.stat_avg_progress": "Avg. progress",
    "course.settings_section_details": "Course details",
    "course.settings_section_cover_image": "Cover image",
    "course.settings_section_dates": "Open / close dates",
    "course.completion_rules_heading": "Course completion rules",
    "course.groups_heading": "Groups / cohorts",
    "course.enrolment_methods_heading": "Enrolment methods",
    "course.gradebook_heading": "Gradebook",
    "course.module_completion_heading": "Module completion",
    "course.quiz_grading_heading": "Quiz & video-question grading",
    "course.change_log_heading": "Change log",
    "course.completes_when_heading": "Course completes when…",
    "course.final_step_certificate_heading": "Final step — certificate (optional)",
    "course.copy_move_heading": "Copy / move this course",
    "course.add_module_button": "Add module",
    "course.tab_course": "Course",
    "course.tab_settings": "Settings",
    "course.tab_participants": "Participants",
    "course.tab_grades": "Grades",
    "course.tab_announcements": "Announcements",
    "course.tab_reviews": "Reviews",
    "course.tab_activity": "Activity",
    "course.tab_more": "More",
    "course_preview.tab_summary": "AI summary",
    # Notifications tabs
    "notifications.tab_smtp": "Email delivery",
    "notifications.tab_templates": "Templates",
    "notifications.tab_rules": "Reminder rules",
    "notifications.tab_log": "Sent mail log",
    "notifications.tab_whatsapp": "WhatsApp",
    "notifications.tab_whatsapp_log": "WhatsApp log",
    # Recognition tabs
    "recognition.tab_skills": "Skills",
    "recognition.tab_badges": "Badges",
    "recognition.tab_certificates": "Certificates",
    "recognition.tab_leaderboard": "Leaderboard",
    "recognition.tab_gaps": "Gap analysis",
    # Org Settings
    "settings.billing_details": "Billing details",
    "settings.razorpay_gateway": "Payment gateway (Razorpay)",
    "settings.language_customisation": "Language customisation",
    "settings.live_classes_heading": "Live Classes (BigBlueButton / Zoom)",
    "settings.bigbluebutton_heading": "BigBlueButton",
    "settings.zoom_heading": "Zoom (Server-to-Server OAuth app)",
    "settings.danger_zone": "Danger zone",
    # Users & Access
    "users.create_user_heading": "Create a user",
    "users.qr_scan_heading": "Scan to join",
    "users.all_users_label": "All users",
    "users.active_label": "active",
}
