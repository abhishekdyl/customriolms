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

    # Learner pages (app/[org]/(learner)/learn/*) — deliberately wider
    # coverage than the rest of this registry (this section includes
    # empty-state copy, error text and small template strings too, not
    # just nav/headings/buttons): a learner's own screens are what an
    # org actually wants fully localised, per the conversation that
    # expanded this registry to them. A template string's {placeholder}
    # is substituted by the page itself after resolving the key — keep
    # the same {name} tokens in every language's translation.
    UIString("common.load_error", "Common (learner)", "Couldn't load your courses. Please refresh."),
    UIString("common.loading", "Common (learner)", "Loading…"),
    UIString("common.locked", "Common (learner)", "Locked"),

    # Course status labels — shared by Home's "Continue learning" cards,
    # My Courses' filter chips, and the Progress page's stats row, so
    # translating one key updates every place that status word appears.
    UIString("course_status.all", "Course status", "All"),
    UIString("course_status.in_progress", "Course status", "In progress"),
    UIString("course_status.completed", "Course status", "Completed"),
    UIString("course_status.not_started", "Course status", "Not started"),
    UIString("course_status.modules_suffix", "Course status", "{count} modules"),

    # Learner Home (learn/page.tsx)
    UIString("learner_home.greeting_morning", "Learner Home", "Good morning"),
    UIString("learner_home.greeting_afternoon", "Learner Home", "Good afternoon"),
    UIString("learner_home.greeting_evening", "Learner Home", "Good evening"),
    UIString("learner_home.this_week", "Learner Home", "This week"),
    UIString("learner_home.days_trained", "Learner Home", "{trained} of {of} days trained"),
    UIString("learner_home.pick_up", "Learner Home", "Pick up"),
    UIString("learner_home.start", "Learner Home", "Start"),
    UIString("learner_home.resume", "Learner Home", "Resume"),
    UIString("learner_home.pick_up_where_left_off", "Learner Home", "Pick up where you left off"),
    UIString("learner_home.start_next_course", "Learner Home", "Start your next course"),
    UIString("learner_home.assigned_to_you", "Learner Home", "Assigned to you"),
    UIString("learner_home.in_progress_suffix", "Learner Home", "{count} in progress"),
    UIString("learner_home.continue_learning", "Learner Home", "Continue learning"),
    UIString("learner_home.active_suffix", "Learner Home", "{count} active"),
    UIString("learner_home.no_courses_title", "Learner Home", "No courses assigned yet"),
    UIString("learner_home.no_courses_body", "Learner Home", "When your team lead or admin assigns you a course, it will show up here."),
    UIString("learner_home.ask_ai", "Learner Home", "Ask AI"),

    # Learner My Courses (learn/courses/page.tsx)
    UIString("learner_courses.tab_catalog", "Learner My Courses", "All Courses"),
    UIString("learner_courses.empty_no_courses", "Learner My Courses", "No courses assigned to you yet"),
    UIString("learner_courses.empty_nothing_here", "Learner My Courses", "Nothing here yet"),

    # Learner Calendar (learn/calendar/page.tsx)
    UIString(
        "learner_calendar.description", "Learner Calendar",
        "Every assigned course, by when it's due — your own due date if your admin set one, otherwise the "
        "course's own close date.",
    ),
    UIString("learner_calendar.overdue_suffix", "Learner Calendar", "{count} overdue."),
    UIString("learner_calendar.today", "Learner Calendar", "Today"),
    UIString("learner_calendar.weekday_sun", "Learner Calendar", "Sun"),
    UIString("learner_calendar.weekday_mon", "Learner Calendar", "Mon"),
    UIString("learner_calendar.weekday_tue", "Learner Calendar", "Tue"),
    UIString("learner_calendar.weekday_wed", "Learner Calendar", "Wed"),
    UIString("learner_calendar.weekday_thu", "Learner Calendar", "Thu"),
    UIString("learner_calendar.weekday_fri", "Learner Calendar", "Fri"),
    UIString("learner_calendar.weekday_sat", "Learner Calendar", "Sat"),
    UIString("learner_calendar.nothing_due", "Learner Calendar", "Nothing due on this date."),
    UIString("learner_calendar.no_due_date_set", "Learner Calendar", "No due date set"),
    UIString("learner_calendar.no_due_date_badge", "Learner Calendar", "No due date"),
    UIString("learner_calendar.due_label", "Learner Calendar", "Due"),
    UIString("learner_calendar.not_set", "Learner Calendar", "Not set"),
    UIString("learner_calendar.opens_label", "Learner Calendar", "Opens"),
    UIString("learner_calendar.progress_label", "Learner Calendar", "Progress"),
    UIString("learner_calendar.open_course", "Learner Calendar", "Open course →"),
    UIString("learner_calendar.overdue_by_hours", "Learner Calendar", "Overdue by {h}h"),
    UIString("learner_calendar.overdue_by_days", "Learner Calendar", "Overdue by {n} day(s)"),
    UIString("learner_calendar.due_today", "Learner Calendar", "Due today, {h}h left"),
    UIString("learner_calendar.due_tomorrow", "Learner Calendar", "Due tomorrow"),
    UIString("learner_calendar.due_in_days", "Learner Calendar", "Due in {n} days"),
    UIString("learner_calendar.live_now", "Learner Calendar", "Live now"),
    UIString("learner_calendar.ended", "Learner Calendar", "Ended"),
    UIString("learner_calendar.scheduled", "Learner Calendar", "Scheduled"),
    UIString("learner_calendar.opening", "Learner Calendar", "Opening…"),
    UIString("learner_calendar.join", "Learner Calendar", "Join"),
    UIString("learner_calendar.view_recording", "Learner Calendar", "View recording"),
    UIString(
        "learner_calendar.join_error", "Learner Calendar",
        "Couldn't get a join link — it may not have started yet.",
    ),

    # Learner Progress (learn/progress/page.tsx)
    UIString("learner_progress.page_title", "Learner Progress", "Progress"),
    UIString("learner_progress.tab_my_progress", "Learner Progress", "My progress"),
    UIString("learner_progress.tab_leaderboard", "Learner Progress", "Leaderboard"),
    UIString("learner_progress.day_streak", "Learner Progress", "Day streak"),
    UIString("learner_progress.org_rank", "Learner Progress", "Org rank"),
    UIString("learner_progress.skill_profile", "Learner Progress", "Skill profile"),
    UIString(
        "learner_progress.weakest_skill_hint", "Learner Progress",
        "{label} is your lowest area — check My Courses for one that builds it.",
    ),
    UIString("learner_progress.skill_profile_empty", "Learner Progress", "Complete a few courses to build your skill profile."),
    UIString("learner_progress.certificates", "Learner Progress", "Certificates"),
    UIString("learner_progress.earned_on", "Learner Progress", "Earned {date}"),
    UIString("learner_progress.cert_locked", "Learner Progress", "Complete an assigned course to unlock a certificate"),
    UIString("learner_progress.badges", "Learner Progress", "Badges"),
    UIString("learner_progress.no_badges", "Learner Progress", "No badges have been set up for your org yet."),
    UIString(
        "learner_progress.leaderboard_description", "Learner Progress",
        "Ranked by total points — earned per your org's points rules.",
    ),
    UIString("learner_progress.all_teams", "Learner Progress", "All teams"),
    UIString("learner_progress.global", "Learner Progress", "Global"),
    UIString("learner_progress.country", "Learner Progress", "Country"),
    UIString("learner_progress.country_not_set", "Learner Progress", "Your country isn't set"),
    UIString("learner_progress.clear_filter", "Learner Progress", "Clear filter"),
    UIString("learner_progress.your_rank", "Learner Progress", "Your rank:"),
    UIString("learner_progress.points_suffix", "Learner Progress", "Points"),
    UIString("learner_progress.progress_colon", "Learner Progress", "Progress:"),
    UIString("learner_progress.pts_to", "Learner Progress", "pts to {name}"),
    UIString("learner_progress.no_one_yet", "Learner Progress", "No one on the leaderboard yet."),

    # Learner Payments (learn/payments/page.tsx)
    UIString("learner_payments.page_title", "Learner Payments", "Payments"),
    UIString("learner_payments.description", "Learner Payments", "Every course you've paid to enrol in, with a downloadable invoice."),
    UIString("learner_payments.load_error", "Learner Payments", "Couldn't load your payments."),
    UIString("learner_payments.download_error", "Learner Payments", "Couldn't download that invoice. Try again in a moment."),
    UIString("learner_payments.empty", "Learner Payments", "You haven't paid for any course enrolment yet."),
    UIString("learner_payments.invoice", "Learner Payments", "Invoice"),
    UIString("learner_payments.downloading", "Learner Payments", "Downloading…"),
    UIString("learner_payments.paid_suffix", "Learner Payments", "Paid {date}"),
    UIString("payment_status.pending", "Learner Payments", "Pending"),
    UIString("payment_status.paid", "Learner Payments", "Paid"),
    UIString("payment_status.failed", "Learner Payments", "Failed"),

    # Common save/role labels shared across every profile-style card
    UIString("common.save", "Common (learner)", "Save"),
    UIString("common.save_changes", "Common (learner)", "Save changes"),
    UIString("common.saving", "Common (learner)", "Saving…"),
    UIString("common.saved", "Common (learner)", "Saved"),
    UIString("role.super_admin", "Common (learner)", "Super Admin"),
    UIString("role.org_admin", "Common (learner)", "Org Admin"),
    UIString("role.team_lead", "Common (learner)", "Team Lead"),
    UIString("role.learner", "Common (learner)", "Learner"),
    UIString("role.custom", "Common (learner)", "Custom role"),

    # Preferred language card (components/shell/preferred-language-card.tsx)
    # — shared by the learner's own profile page and every other role's
    # (components/shell/profile-fields-page.tsx), so translating this
    # section benefits every role, not just learners.
    UIString("preferred_language.heading", "Preferred Language", "Preferred language"),
    UIString(
        "preferred_language.description", "Preferred Language",
        "Which language your menus, page headings and buttons show in — wherever your organization has "
        "customised them. This is separate from course and quiz content languages, which you switch "
        "per-quiz instead.",
    ),
    UIString("preferred_language.language_label", "Preferred Language", "Language"),
    UIString("preferred_language.save_error", "Preferred Language", "Couldn't save — try again."),
    UIString("preferred_language.saved", "Preferred Language", "Saved."),

    # Learner Profile (learn/profile/page.tsx)
    UIString("learner_profile.no_team", "Learner Profile", "No team yet"),
    UIString("learner_profile.avatar_change", "Learner Profile", "Change"),
    UIString("learner_profile.avatar_uploading", "Learner Profile", "Uploading…"),
    UIString("learner_profile.avatar_error", "Learner Profile", "Couldn't upload — try a smaller image."),
    UIString("learner_profile.details_title", "Learner Profile", "Your details"),
    UIString("learner_profile.full_name", "Learner Profile", "Full name"),
    UIString("learner_profile.email", "Learner Profile", "Email"),
    UIString("learner_profile.email_hint", "Learner Profile", "This is your login. Ask your admin if it needs to change."),
    UIString("learner_profile.username", "Learner Profile", "Username"),
    UIString("learner_profile.username_hint_custom", "Learner Profile", "You can log in with this username instead of your email."),
    UIString(
        "learner_profile.username_hint_mirrors", "Learner Profile",
        "Your organization hasn't turned on custom usernames yet — this mirrors your email.",
    ),
    UIString("learner_profile.team", "Learner Profile", "Team"),
    UIString("learner_profile.role", "Learner Profile", "Role"),
    UIString("learner_profile.phone", "Learner Profile", "Phone"),
    UIString("learner_profile.location", "Learner Profile", "Location"),
    UIString("learner_profile.city", "Learner Profile", "City"),
    UIString("learner_profile.country", "Learner Profile", "Country"),
    UIString("learner_profile.select_country", "Learner Profile", "Select country…"),
    UIString(
        "learner_profile.country_hint", "Learner Profile",
        "Some course modules are only available to learners from a specific country.",
    ),
    UIString("learner_profile.name_required_error", "Learner Profile", "Please enter your name."),
    UIString("learner_profile.save_generic_error", "Learner Profile", "Couldn't save. Please try again."),
    UIString("learner_profile.additional_details_title", "Learner Profile", "Additional details"),
    UIString("learner_profile.additional_details_hint", "Learner Profile", "Set by your organization."),
    UIString("learner_profile.yes", "Learner Profile", "Yes"),
    UIString("learner_profile.select_placeholder", "Learner Profile", "Select…"),
    UIString("learner_profile.password_title", "Learner Profile", "Password"),
    UIString("learner_profile.password_hint", "Learner Profile", "Changing it signs you out on your other devices."),
    UIString("learner_profile.current_password", "Learner Profile", "Current password"),
    UIString("learner_profile.new_password", "Learner Profile", "New password"),
    UIString("learner_profile.confirm_password", "Learner Profile", "Confirm new password"),
    UIString("learner_profile.updating", "Learner Profile", "Updating…"),
    UIString("learner_profile.update_password", "Learner Profile", "Update password"),
    UIString("learner_profile.password_updated", "Learner Profile", "Password updated"),
    UIString("learner_profile.password_too_short", "Learner Profile", "New password must be at least 8 characters."),
    UIString("learner_profile.password_mismatch", "Learner Profile", "New passwords don't match."),
    UIString("learner_profile.password_update_error", "Learner Profile", "Couldn't update your password."),
    UIString("learner_profile.devices_title", "Learner Profile", "Devices"),
    UIString(
        "learner_profile.devices_hint", "Learner Profile",
        "Signed in somewhere you don't recognise, or lost a device? End every session.",
    ),
    UIString("learner_profile.logout_everywhere_confirm", "Learner Profile", "Log out everywhere, including here?"),
    UIString("learner_profile.logging_out", "Learner Profile", "Logging out…"),
    UIString("learner_profile.confirm_logout_everywhere", "Learner Profile", "Yes, log out everywhere"),
    UIString("learner_profile.cancel", "Learner Profile", "Cancel"),
    UIString("learner_profile.logout_all_devices", "Learner Profile", "Log out of all devices"),
    UIString("learner_profile.logout_error", "Learner Profile", "Couldn't log out. Please try again."),

    # Profile (common) — components/shell/profile-fields-page.tsx, the
    # Edit Profile page every role except learner lands on (Org Admin,
    # Team Lead, custom role, Super Admin).
    UIString("profile_common.heading", "Profile (common)", "Your profile"),
    UIString(
        "profile_common.description", "Profile (common)",
        "Extra details your organization asks every user for, beyond name and email.",
    ),
    UIString("profile_common.no_custom_fields", "Profile (common)", "Your org hasn't defined any custom profile fields yet."),
    UIString(
        "profile_common.required_fields_notice", "Profile (common)",
        "Your organization requires the field(s) marked * below before you can continue.",
    ),
    UIString("profile_common.full_name", "Profile (common)", "Full name"),
    UIString("profile_common.email", "Profile (common)", "Email"),
    UIString("profile_common.email_hint", "Profile (common)", "This is your login. Ask your admin if it needs to change."),
    UIString("profile_common.username", "Profile (common)", "Username"),
    UIString("profile_common.username_hint_custom", "Profile (common)", "You can log in with this username instead of your email."),
    UIString(
        "profile_common.username_hint_mirrors", "Profile (common)",
        "Your organization hasn't turned on custom usernames yet — this mirrors your email.",
    ),
    UIString("profile_common.team", "Profile (common)", "Team"),
    UIString("profile_common.save_generic_error", "Profile (common)", "Couldn't save — try again."),
    UIString("profile_common.password_title", "Profile (common)", "Password"),
    UIString("profile_common.password_hint", "Profile (common)", "Changing it signs you out on your other devices."),
    UIString("profile_common.current_password", "Profile (common)", "Current password"),
    UIString("profile_common.new_password", "Profile (common)", "New password"),
    UIString("profile_common.confirm_password", "Profile (common)", "Confirm new password"),
    UIString("profile_common.password_too_short", "Profile (common)", "New password must be at least 8 characters."),
    UIString("profile_common.password_mismatch", "Profile (common)", "New passwords don't match."),
    UIString("profile_common.password_update_error", "Profile (common)", "Couldn't change your password."),
    UIString("profile_common.change_password", "Profile (common)", "Change password"),
    UIString("profile_common.password_updated", "Profile (common)", "Password changed."),
    UIString("profile_common.phone", "Profile (common)", "Phone"),
    UIString("profile_common.location", "Profile (common)", "Location"),
    UIString("profile_common.location_hint", "Profile (common)", "e.g. Head Office, Sector 5"),
    UIString("profile_common.city", "Profile (common)", "City"),
    UIString("profile_common.city_hint", "Profile (common)", "e.g. Bengaluru"),
    UIString("profile_common.country", "Profile (common)", "Country"),
    UIString("profile_common.select_country", "Profile (common)", "Select country…"),
    UIString("profile_common.pincode", "Profile (common)", "Pincode"),
    UIString("profile_common.pincode_hint", "Profile (common)", "e.g. 560001"),
    UIString("profile_common.pincode_required_error", "Profile (common)", "Pincode is required for your role."),

    # Instructor Dashboard — app/[org]/(dashboard)/dashboard/page.tsx
    # (Org Admin's org-wide view and Team Lead's "My Team" view).
    UIString("dashboard.search_placeholder", "Instructor Dashboard", "Search teams, skills…"),
    UIString("dashboard.active_learners", "Instructor Dashboard", "Active learners"),
    UIString("dashboard.org_completion", "Instructor Dashboard", "Org completion"),
    UIString("dashboard.not_started", "Instructor Dashboard", "Not started"),
    UIString("dashboard.lowest_completion", "Instructor Dashboard", "Lowest completion"),
    UIString(
        "dashboard.lowest_completion_detail", "Instructor Dashboard",
        "{team} is at {pct}% average course completion — the lowest of any team with members.",
    ),
    UIString("dashboard.team_performance", "Instructor Dashboard", "Team performance"),
    UIString("dashboard.col_team", "Instructor Dashboard", "Team"),
    UIString("dashboard.col_members", "Instructor Dashboard", "Members"),
    UIString("dashboard.col_completion", "Instructor Dashboard", "Completion"),
    UIString("dashboard.no_teams", "Instructor Dashboard", "No teams yet."),
    UIString("dashboard.no_teams_match", "Instructor Dashboard", 'No teams match "{query}".'),
    UIString("dashboard.skill_coverage", "Instructor Dashboard", "Skill coverage by team"),
    UIString("dashboard.no_skills", "Instructor Dashboard", "No skills defined yet."),
    UIString("dashboard.no_results", "Instructor Dashboard", 'No results for "{query}".'),
    UIString("dashboard.scroll_hint", "Instructor Dashboard", "Scroll to see all skills →"),
    UIString("dashboard.view_report", "Instructor Dashboard", "View report"),
    UIString("dashboard.assign_course", "Instructor Dashboard", "Assign course"),
    UIString("dashboard.members_count", "Instructor Dashboard", "{count} members"),
    UIString("dashboard.no_team_members", "Instructor Dashboard", "No one is on this team yet — add someone below."),
    UIString("dashboard.add_to_team", "Instructor Dashboard", "Add to this team"),
    UIString("dashboard.adding", "Instructor Dashboard", "Adding…"),
    UIString("dashboard.add_selected", "Instructor Dashboard", "Add {count} selected"),
    UIString("dashboard.remove_from_team", "Instructor Dashboard", "Remove from team"),
    UIString("dashboard.assign_course_to", "Instructor Dashboard", "Assign a course to {team}"),
    UIString("dashboard.loading_courses", "Instructor Dashboard", "Loading courses…"),
    UIString(
        "dashboard.no_published_courses", "Instructor Dashboard",
        "No published courses yet — ask your Org Admin to publish one first.",
    ),
    UIString("dashboard.assigned_check", "Instructor Dashboard", "Assigned ✓"),
    UIString("dashboard.close", "Instructor Dashboard", "Close"),
    UIString("dashboard.team_members", "Instructor Dashboard", "Team members"),
    UIString("dashboard.team_completion", "Instructor Dashboard", "Team completion"),
    UIString(
        "dashboard.nudge_notice", "Instructor Dashboard",
        "{n} of {total} learners haven't started any assigned course yet — a nudge is suggested.",
    ),
    UIString("dashboard.your_teams", "Instructor Dashboard", "Your teams"),
    UIString("dashboard.view_combined_report", "Instructor Dashboard", "View combined report"),
    UIString(
        "dashboard.no_managed_teams", "Instructor Dashboard",
        "You don't manage any team yet — ask your Org Admin to create one, or to give you access to an existing "
        "one under Users & Access.",
    ),

    # Admin Courses — app/[org]/(dashboard)/courses/page.tsx and
    # components/shell/courses/course-card.tsx.
    UIString("admin_courses.all_categories", "Admin Courses", "All"),
    UIString("admin_courses.select", "Admin Courses", "Select"),
    UIString("admin_courses.cancel", "Admin Courses", "Cancel"),
    UIString("admin_courses.categories", "Admin Courses", "Categories"),
    UIString("admin_courses.categories_done", "Admin Courses", "Done"),
    UIString("admin_courses.import", "Admin Courses", "Import"),
    UIString("admin_courses.new_course", "Admin Courses", "New course"),
    UIString("admin_courses.selected_count", "Admin Courses", "{count} selected"),
    UIString("admin_courses.assign_to_teams", "Admin Courses", "Assign to team(s)"),
    UIString("admin_courses.delete_selected", "Admin Courses", "Delete selected"),
    UIString("admin_courses.loading", "Admin Courses", "Loading courses…"),
    UIString("admin_courses.load_error", "Admin Courses", "Couldn't load courses — is the backend running?"),
    UIString("admin_courses.no_courses_in_category", "Admin Courses", "No courses in this category yet."),
    UIString("admin_courses.uncategorized", "Admin Courses", "Uncategorized"),
    UIString(
        "admin_courses.not_visible_tooltip", "Admin Courses",
        "Not visible to any learner yet, even if already assigned — publish it from the Settings tab",
    ),
    UIString("admin_courses.draft_badge", "Admin Courses", "Draft"),
    UIString("admin_courses.modules_enrolled", "Admin Courses", "{modules} modules · {enrolled} enrolled"),
    UIString("admin_courses.manage", "Admin Courses", "Manage"),
    UIString("admin_courses.assign", "Admin Courses", "Assign"),
    UIString("admin_courses.view_course", "Admin Courses", "View Course"),
    UIString("admin_courses.view_course_tooltip", "Admin Courses", "Walk through this course exactly like a learner would"),
    UIString("admin_courses.copy_link_tooltip", "Admin Courses", "Copy shareable course link"),
    UIString(
        "admin_courses.duplicate_tooltip", "Admin Courses",
        "Duplicate this course — same modules, restrictions, grading, as a new draft",
    ),
    UIString("admin_courses.export_tooltip", "Admin Courses", "Export as a file — to import into another org/environment"),
    UIString("admin_courses.export_error", "Admin Courses", "Couldn't export this course."),
    UIString("admin_courses.edit_tooltip", "Admin Courses", "Edit course"),
    UIString("admin_courses.delete_tooltip", "Admin Courses", "Delete course"),
    UIString("admin_courses.delete_confirm", "Admin Courses", 'Delete "{title}"?'),
    UIString("admin_courses.bulk_delete_confirm", "Admin Courses", "Delete {count} course(s)? This can't be undone."),
    UIString("admin_courses.delete", "Admin Courses", "Delete"),
    UIString("admin_courses.no_category_option", "Admin Courses", "No category"),
    UIString("admin_courses.duration_placeholder", "Admin Courses", "45 min"),
    UIString(
        "admin_courses.create_description", "Admin Courses",
        "Start with just a title — you'll add modules, quizzes, completion rules and a cover image on the next "
        "screen. It starts as a draft (hidden from every learner, even once assigned) until you publish it.",
    ),
    UIString("admin_courses.course_title_placeholder", "Admin Courses", "Course title"),
    UIString("admin_courses.opens_label", "Admin Courses", "Opens / create date *"),
    UIString("admin_courses.closes_label", "Admin Courses", "Closes (optional)"),
    UIString("admin_courses.close_after_open_error", "Admin Courses", "Close date must be after the open date."),
    UIString(
        "admin_courses.dates_hint", "Admin Courses",
        "The open date can't be in the past, and a close date (if set) must be later than it. After closing, no "
        "one new can be assigned and learners can't make further progress — anything already completed stays.",
    ),
    UIString("admin_courses.creating", "Admin Courses", "Creating…"),
    UIString("admin_courses.create_and_add_modules", "Admin Courses", "Create & add modules"),
    UIString("admin_courses.create_error", "Admin Courses", "Couldn't create the course."),
    UIString("admin_courses.import_course_title", "Admin Courses", "Import a course"),
    UIString("admin_courses.import_success", "Admin Courses", 'Imported as "{title}" — it starts as a draft.'),
    UIString("admin_courses.needs_attention", "Admin Courses", "Needs your attention:"),
    UIString("admin_courses.open_course", "Admin Courses", "Open course"),
    UIString("admin_courses.close", "Admin Courses", "Close"),
    UIString(
        "admin_courses.import_description", "Admin Courses",
        "Brings back a course's modules, quiz questions, restrictions, groups and completion rules from a file an "
        "earlier Export produced. Real files (a module's video/doc/SCORM package, the cover image, question "
        "images) aren't in the export — you'll re-upload those after. The course comes in as a new draft here.",
    ),
    UIString("admin_courses.choose_file", "Admin Courses", "Choose a .json export file"),
    UIString("admin_courses.not_export_file_error", "Admin Courses", "This doesn't look like a course export file."),
    UIString("admin_courses.cant_read_file_error", "Admin Courses", "Couldn't read that file — is it a course export .json?"),
    UIString("admin_courses.import_generic_error", "Admin Courses", "Couldn't import this file."),
    UIString("admin_courses.importing", "Admin Courses", "Importing…"),
    UIString("admin_courses.import_button", "Admin Courses", "Import"),

    # Question Banks — app/[org]/(dashboard)/question-banks/page.tsx.
    UIString("qbank.new_bank_name_placeholder", "Question Banks", "New bank name"),
    UIString("qbank.create", "Question Banks", "Create"),
    UIString("qbank.enter_name_first", "Question Banks", "Enter a bank name first."),
    UIString("qbank.loading", "Question Banks", "Loading…"),
    UIString("qbank.no_banks", "Question Banks", "No question banks yet."),
    UIString("qbank.question_count", "Question Banks", "{count} questions"),
    UIString("qbank.rename_tooltip", "Question Banks", "Rename this bank"),
    UIString("qbank.rename_placeholder", "Question Banks", "Bank name"),
    UIString("qbank.delete_bank_confirm", "Question Banks", 'Delete "{name}" and all its questions?'),
    UIString("qbank.all_banks", "Question Banks", "All banks"),
    UIString("qbank.bulk_add_title", "Question Banks", "Bulk-add questions from an Aiken-format .txt file"),
    UIString("qbank.bulk_add_subtitle", "Question Banks", "— MCQ, True/False and short-answer all supported"),
    UIString("qbank.download_sample", "Question Banks", "Download sample"),
    UIString("qbank.download_picture_sample", "Question Banks", "Download picture sample (.zip)"),
    UIString("qbank.choose_file", "Question Banks", "Choose file"),
    UIString("qbank.importing", "Question Banks", "Importing…"),
    UIString(
        "qbank.images_hint", "Question Banks",
        "Want pictures on a question or its options? Add IMAGE: elephant.png right after the question for a "
        "question picture, or at the end of an option line for an option picture — A) IMAGE: nike.png for a "
        "picture with no text, or A) Nike swoosh IMAGE: nike.png for text and a picture together. Then upload a "
        ".zip containing your .txt plus those image files instead of a plain .txt. See the picture sample above "
        "for a worked example.",
    ),
    UIString("qbank.imported_count", "Question Banks", "Imported {count} questions."),
    UIString("qbank.import_failed", "Question Banks", "Import failed."),
    UIString("qbank.delete_question_confirm", "Question Banks", "Delete this question?"),
    UIString("qbank.cancel", "Question Banks", "Cancel"),
    UIString("qbank.save_changes", "Question Banks", "Save changes"),
    UIString("qbank.saving", "Question Banks", "Saving…"),
    UIString("qbank.save_question", "Question Banks", "Save question"),
    UIString("qbank.add_question", "Question Banks", "Add question"),

    # Users & Access — app/[org]/(dashboard)/users/page.tsx.
    UIString("users_admin.managed_teams_title", "Users & Access", "{name}'s team access"),
    UIString(
        "users_admin.managed_teams_desc", "Users & Access",
        "By default a Team Lead sees and manages every team in the org. Restrict this Team Lead to just the teams "
        "they should handle.",
    ),
    UIString("users_admin.all_teams_default", "Users & Access", "All teams (default)"),
    UIString(
        "users_admin.all_teams_default_hint", "Users & Access",
        "Sees and manages every team in the org, including new ones created later",
    ),
    UIString("users_admin.only_selected_teams", "Users & Access", "Only selected teams"),
    UIString("users_admin.only_selected_teams_hint", "Users & Access", "Pick exactly which teams below"),
    UIString("users_admin.no_teams_yet", "Users & Access", "No teams yet."),
    UIString("users_admin.cancel", "Users & Access", "Cancel"),
    UIString("users_admin.team_access_error", "Users & Access", "Couldn't update team access — try again."),
    UIString("users_admin.custom_fields_title", "Users & Access", "Custom profile fields"),
    UIString("users_admin.add_field", "Users & Access", "Add field"),
    UIString(
        "users_admin.custom_fields_desc", "Users & Access",
        "Extra questions every user in your org sees on their own profile, beyond the built-in fields.",
    ),
    UIString("users_admin.loading", "Users & Access", "Loading…"),
    UIString("users_admin.no_custom_fields", "Users & Access", "No custom fields yet."),
    UIString("users_admin.new_field", "Users & Access", "New field"),
    UIString("users_admin.label", "Users & Access", "Label"),
    UIString("users_admin.label_placeholder", "Users & Access", "e.g. Employee ID"),
    UIString("users_admin.shortname_label", "Users & Access", "Shortname (key)"),
    UIString("users_admin.shortname_placeholder", "Users & Access", "e.g. employee_id"),
    UIString("users_admin.field_type_label", "Users & Access", "Field type"),
    UIString("users_admin.required", "Users & Access", "Required"),
    UIString("users_admin.options_label", "Users & Access", "Options (comma-separated)"),
    UIString("users_admin.options_placeholder", "Users & Access", "e.g. Morning, Evening, Night"),
    UIString("users_admin.shortname_label_required_error", "Users & Access", "Shortname and label are both required."),
    UIString(
        "users_admin.options_required_error", "Users & Access",
        "Add at least one option (comma-separated) for radio/dropdown fields.",
    ),
    UIString("users_admin.field_create_error", "Users & Access", "Couldn't create field."),
    UIString("users_admin.field_added_toast", "Users & Access", "Field added."),
    UIString("users_admin.adding", "Users & Access", "Adding…"),
    UIString("users_admin.field_type_short_text", "Users & Access", "Short text"),
    UIString("users_admin.field_type_long_text", "Users & Access", "Long text"),
    UIString("users_admin.field_type_checkbox", "Users & Access", "Checkbox"),
    UIString("users_admin.field_type_radio", "Users & Access", "Radio buttons"),
    UIString("users_admin.field_type_select", "Users & Access", "Dropdown"),
    UIString("users_admin.field_type_datetime", "Users & Access", "Date/Time"),
    UIString("users_admin.seats_used", "Users & Access", "{active} of {limit} seats used"),
    UIString("users_admin.seats_hint_base", "Users & Access", "Suspended or removed users don't count against your limit"),
    UIString("users_admin.seats_hint_suspended_suffix", "Users & Access", " — {count} currently suspended"),
    UIString("users_admin.allowed_domains_title", "Users & Access", "Allowed email domains"),
    UIString("users_admin.domains_placeholder", "Users & Access", "example.com, partner-example.com"),
    UIString(
        "users_admin.domains_hint", "Users & Access",
        'Comma-separated, no "@" needed. Blocks invites, bulk CSV rows, and self-registration from any other '
        "domain. Leave blank to allow any domain. Doesn't affect existing members.",
    ),
    UIString("users_admin.domains_restricted", "Users & Access", "Invites are restricted to {domains}."),
    UIString("users_admin.domains_unrestricted", "Users & Access", "No restriction — any email domain can be invited."),
    UIString("users_admin.domains_updated_toast", "Users & Access", "Allowed domains updated."),
    UIString("users_admin.bulk_csv_drop", "Users & Access", "Drop a CSV to bulk-invite learners"),
    UIString("users_admin.bulk_csv_auto_assign", "Users & Access", "Assigns team and role automatically from the file"),
    UIString("users_admin.bulk_csv_rows_skipped_suffix", "Users & Access", " — rows outside {domains} are skipped"),
    UIString(
        "users_admin.bulk_csv_required_cols", "Users & Access",
        "Required columns: name*, email*. Optional: team_name, role, phone, location, city, country.",
    ),
    UIString("users_admin.bulk_csv_must_include", "Users & Access", "Must also include: {fields}"),
    UIString("users_admin.bulk_csv_blocked", "Users & Access", "Blocked — no seats left"),
    UIString("users_admin.choose_csv", "Users & Access", "Choose CSV file"),
    UIString("users_admin.uploading", "Users & Access", "Uploading…"),
    UIString("users_admin.download_template", "Users & Access", "Download template"),
    UIString("users_admin.invited_count", "Users & Access", "{count} invited"),
    UIString(
        "users_admin.temp_password_notice", "Users & Access",
        "All start on Password@123 — they'll set their own on first login.",
    ),
    UIString("users_admin.already_registered", "Users & Access", "{count} already registered"),
    UIString("users_admin.outside_allowed_domain", "Users & Access", "{count} outside allowed domain"),
    UIString("users_admin.skipped_no_seats", "Users & Access", "{count} skipped — no seats left"),
    UIString("users_admin.csv_upload_failed", "Users & Access", "Upload failed."),
    UIString("users_admin.csv_drop_error", "Users & Access", "Please drop a .csv file."),
    UIString("users_admin.only_domains_allowed", "Users & Access", "Only {domains} emails allowed"),
    UIString("users_admin.full_name_placeholder", "Users & Access", "Full name"),
    UIString("users_admin.work_email_placeholder", "Users & Access", "Work email"),
    UIString("users_admin.no_team_option", "Users & Access", "No team"),
    UIString("users_admin.creating_user", "Users & Access", "Creating…"),
    UIString("users_admin.create_user_submit", "Users & Access", "Create user"),
    UIString("users_admin.create_user_error", "Users & Access", "Couldn't create that user."),
    UIString(
        "users_admin.account_created_notice", "Users & Access",
        "Account created. Share the temporary password Password@123 with them — they'll be asked to set their "
        "own on first login.",
    ),
    UIString("users_admin.app_install_hint", "Users & Access", "Opens the Riosmart app — installs on any phone"),
    UIString("users_admin.copy", "Users & Access", "Copy"),
    UIString("users_admin.kiosk_hint", "Users & Access", "Good for a printed poster at a shift-floor kiosk"),
    UIString("users_admin.selected_count", "Users & Access", "{count} selected"),
    UIString("users_admin.move_to_team_placeholder", "Users & Access", "Move to team…"),
    UIString("users_admin.no_team_unassign", "Users & Access", "No team (unassign)"),
    UIString("users_admin.apply", "Users & Access", "Apply"),
    UIString("users_admin.change_role_placeholder", "Users & Access", "Change role…"),
    UIString("users_admin.suspend_selected", "Users & Access", "Suspend selected"),
    UIString("users_admin.remove_users_confirm", "Users & Access", "Remove {count} users?"),
    UIString("users_admin.confirm", "Users & Access", "Confirm"),
    UIString("users_admin.remove_selected", "Users & Access", "Remove selected"),
    UIString("users_admin.clear", "Users & Access", "Clear"),
    UIString("users_admin.loading_users", "Users & Access", "Loading users…"),
    UIString("users_admin.col_name", "Users & Access", "Name"),
    UIString("users_admin.col_team", "Users & Access", "Team"),
    UIString("users_admin.col_role", "Users & Access", "Role"),
    UIString("users_admin.col_progress", "Users & Access", "Progress"),
    UIString("users_admin.col_actions", "Users & Access", "Actions"),
    UIString("users_admin.view_edit_profile_tooltip", "Users & Access", "View / edit profile"),
    UIString("users_admin.view_profile_tooltip", "Users & Access", "View profile"),
    UIString("users_admin.suspended_badge", "Users & Access", "Suspended"),
    UIString("users_admin.pending_badge", "Users & Access", "Pending approval"),
    UIString("users_admin.progress_not_built_tooltip", "Users & Access", "Course progress tracking isn't built yet"),
    UIString("users_admin.reject_question", "Users & Access", "Reject?"),
    UIString("users_admin.remove_question", "Users & Access", "Remove?"),
    UIString("users_admin.managed_teams_tooltip", "Users & Access", "Which teams this Team Lead manages"),
    UIString("users_admin.approve_tooltip", "Users & Access", "Approve — let them log in"),
    UIString("users_admin.reactivate_tooltip", "Users & Access", "Reactivate"),
    UIString("users_admin.suspend_tooltip", "Users & Access", "Suspend"),
    UIString("users_admin.reject_tooltip", "Users & Access", "Reject"),
    UIString("users_admin.remove_tooltip", "Users & Access", "Remove"),
    UIString(
        "users_admin.bulk_action_failed", "Users & Access",
        "{action}: {failed} of {total} failed (likely your own account, which can't be changed this way).",
    ),
    UIString("users_admin.action_move_to_team", "Users & Access", "Move to team"),
    UIString("users_admin.action_change_role", "Users & Access", "Change role"),
    UIString("users_admin.action_suspend", "Users & Access", "Suspend"),
    UIString("users_admin.action_remove", "Users & Access", "Remove"),

    # Recognition — components/shell/recognition/*.tsx (Skills, Badges,
    # Certificates, Leaderboard and Gap analysis tabs).
    UIString("recognition.loading", "Recognition", "Loading…"),
    UIString("recognition.delete", "Recognition", "Delete"),
    UIString("recognition.cancel", "Recognition", "Cancel"),
    UIString("recognition.edit_tooltip", "Recognition", "Edit"),
    UIString("recognition.rename_tooltip", "Recognition", "Rename"),
    UIString("recognition.add", "Recognition", "Add"),
    UIString(
        "recognition.skills_desc", "Recognition",
        "Skills power the skill profile radar (learner app) and the skill-coverage heatmap (Dashboard). Tag a "
        "module with a skill under Courses → Manage → module → Skills, and both update automatically.",
    ),
    UIString("recognition.delete_skill_confirm", "Recognition", 'Delete "{name}"? It disappears from the heatmap and any learner profile.'),
    UIString("recognition.enter_skill_name_error", "Recognition", "Enter a skill name first."),
    UIString("recognition.skill_name_placeholder", "Recognition", "Skill name"),
    UIString("recognition.add_skill", "Recognition", "Add skill"),
    UIString(
        "recognition.badges_desc", "Recognition",
        "Badges are awarded automatically when a learner meets the criteria — shown on their Progress tab and "
        "factored into leaderboard standing.",
    ),
    UIString("recognition.pick_course_placeholder", "Recognition", "Pick a course…"),
    UIString("recognition.pick_category_placeholder", "Recognition", "Pick a category…"),
    UIString(
        "recognition.delete_badge_confirm", "Recognition",
        'Delete "{name}" badge? Learners who earned it keep it, but it won\'t be awarded again.',
    ),
    UIString("recognition.add_badge", "Recognition", "Add badge"),
    UIString("recognition.new_badge_default_name", "Recognition", "New badge"),
    UIString("recognition.criteria_streak", "Recognition", "Day login streak of"),
    UIString("recognition.criteria_category_complete", "Recognition", "Completes every course in category"),
    UIString("recognition.criteria_perfect_scores", "Recognition", "Perfect quiz scores, count of"),
    UIString("recognition.criteria_team_rank_pct", "Recognition", "Ranks in top % of team"),
    UIString("recognition.criteria_course_complete", "Recognition", "Completes course"),
    UIString("recognition.hint_streak", "Recognition", "e.g. 7 (days)"),
    UIString("recognition.hint_category_complete", "Recognition", "Category name"),
    UIString("recognition.hint_perfect_scores", "Recognition", "e.g. 3 (count)"),
    UIString("recognition.hint_team_rank_pct", "Recognition", "e.g. 10 (top %)"),
    UIString("recognition.hint_course_complete", "Recognition", "Course id"),
    UIString(
        "recognition.gaps_desc", "Recognition",
        "Every team/skill combination scoring below 60, ranked worst first, with a course that already has a "
        'module tagged for that skill — the same idea behind the "AI insight" callouts on the Dashboard, applied '
        "consistently across every team and skill instead of one hand-written example.",
    ),
    UIString("recognition.no_gaps", "Recognition", "No gaps below the 60 threshold right now."),
    UIString("recognition.gap_scoring", "Recognition", "Scoring {score} ·"),
    UIString("recognition.gap_course_closes", "Recognition", '"{course}" would close most of the gap'),
    UIString(
        "recognition.gap_no_course", "Recognition",
        "No course tags this skill yet — tag a module under Courses → Manage → module → Skills",
    ),
    UIString("recognition.ranked_by_points", "Recognition", "Ranked by total points — earned per the points rules set below."),
    UIString("recognition.points_settings", "Recognition", "Points settings"),
    UIString("recognition.levels_tiers", "Recognition", "Levels/Tiers"),
    UIString("recognition.points_rules", "Recognition", "Points rules"),
    UIString("recognition.global_scope", "Recognition", "Global"),
    UIString("recognition.country_scope", "Recognition", "Country"),
    UIString("recognition.all_countries", "Recognition", "All countries"),
    UIString("recognition.clear_filter", "Recognition", "Clear filter"),
    UIString("recognition.no_team", "Recognition", "No team"),
    UIString("recognition.no_learners_rank", "Recognition", "No learners to rank yet."),
    UIString(
        "recognition.cert_design_desc", "Recognition",
        "Design how certificates look — your own background image, brand color, and which fields print on it. "
        "Assign a template to a course under Courses → Manage → Certificate on completion.",
    ),
    UIString("recognition.delete_template_confirm", "Recognition", "Delete template?"),
    UIString("recognition.add_template", "Recognition", "Add template"),
    UIString("recognition.new_template_default_name", "Recognition", "New template"),
    UIString("recognition.cert_verified_badge", "Recognition", "This certificate is verified and authentic"),
    UIString("recognition.cert_label", "Recognition", "Certificate"),
    UIString("recognition.awarded_to", "Recognition", "Awarded to"),
    UIString("recognition.issued_by", "Recognition", "Issued by"),
    UIString("recognition.course_label", "Recognition", "Course"),
    UIString("recognition.completed_label", "Recognition", "Completed"),
    UIString("recognition.verification_code", "Recognition", "Verification code"),
    UIString("recognition.link_copied", "Recognition", "Link copied"),
    UIString("recognition.copy_link", "Recognition", "Copy link"),
    UIString("recognition.add_to_linkedin", "Recognition", "Add to LinkedIn"),
    UIString("recognition.issued_tab", "Recognition", "Issued"),
    UIString("recognition.design_template_tab", "Recognition", "Design template"),
    UIString(
        "recognition.issued_desc", "Recognition",
        "Issued automatically when a learner completes a course's required modules. Revoking removes it from the "
        "learner's Progress tab immediately.",
    ),
    UIString("recognition.search_cert_placeholder", "Recognition", "Search by learner or course…"),
    UIString("recognition.view_share_page", "Recognition", "View share page"),
    UIString("recognition.copied", "Recognition", "Copied"),
    UIString("recognition.revoke_confirm", "Recognition", "Revoke?"),
    UIString("recognition.revoke", "Recognition", "Revoke"),
    UIString("recognition.no_certs_match", "Recognition", 'No certificates match "{query}"'),
    UIString("recognition.no_certs_issued", "Recognition", "No certificates issued yet."),
    UIString("recognition.no_template_available", "Recognition", "No template available."),
    UIString("recognition.search_placeholder", "Recognition", "Search…"),

    # Reports
    UIString("reports.range_7_days", "Reports", "7 days"),
    UIString("reports.range_14_days", "Reports", "14 days"),
    UIString("reports.range_30_days", "Reports", "30 days"),
    UIString("reports.activity_days", "Reports", "Activity (last {days} days)"),
    UIString("reports.modules_completed", "Reports", "Modules completed"),
    UIString("reports.quiz_attempts", "Reports", "Quiz attempts"),
    UIString("reports.certificates", "Reports", "Certificates"),
    UIString("reports.team_filter_notice", "Reports", "Showing just {team}'s report."),
    UIString("reports.this_team", "Reports", "this team"),
    UIString("reports.clear_filter", "Reports", "Clear filter"),
    UIString("reports.loading", "Reports", "Loading…"),
    UIString("reports.stat_learners", "Reports", "Learners"),
    UIString("reports.stat_published_courses", "Reports", "Published courses"),
    UIString("reports.stat_avg_completion", "Reports", "Avg completion"),
    UIString("reports.not_started_pct", "Reports", "{pct}% not started"),
    UIString("reports.stat_quiz_pass_rate", "Reports", "Quiz pass rate"),
    UIString("reports.attempts_count", "Reports", "{count} attempts"),
    UIString("reports.stat_certificates_issued", "Reports", "Certificates issued"),
    UIString("reports.course_performance", "Reports", "Course performance"),
    UIString("reports.export_csv", "Reports", "Export CSV"),
    UIString("reports.col_course", "Reports", "Course"),
    UIString("reports.col_enrolled", "Reports", "Enrolled"),
    UIString("reports.col_completed", "Reports", "Completed"),
    UIString("reports.col_avg_grade", "Reports", "Avg grade"),
    UIString("reports.col_pass_rate", "Reports", "Pass rate"),
    UIString("reports.col_certificates", "Reports", "Certificates"),
    UIString("reports.no_courses", "Reports", "No courses to report on yet."),
    UIString("reports.draft_badge", "Reports", "Draft"),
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
