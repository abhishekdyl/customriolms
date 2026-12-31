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
    # New top-level group replacing the old independent Teams/Users &
    # Access/Roles items (see components/shell/sidebar.tsx's
    # USER_MANAGEMENT_SUBMENU) — nav.teams/nav.users/nav.roles below are
    # now this group's own SUB-item labels instead of top-level ones,
    # with nav.users' default text updated from "Users & Access" to
    # "All Users" (its page split into several — see nav.users_access
    # etc.) and nav.roles' from "Roles" to "Roles & Permissions", same
    # key-reuse reasoning as nav.billing below.
    UIString("nav.user_management", "Navigation", "User Management"),
    UIString("nav.teams", "Navigation", "Teams"),
    # New top-level group replacing the old independent Courses/Question
    # Banks/Live Classes items (see components/shell/sidebar.tsx's
    # LEARNING_MANAGEMENT_SUBMENU) — nav.courses/nav.question_banks/
    # nav.live_classes below are now this group's own SUB-item labels
    # instead of top-level ones (nav.courses is ALSO still team_lead's
    # own plain "Courses" label, unaffected by the grouping), with
    # nav.courses' default text updated from "Courses" to "All Courses"
    # and nav.question_banks' from "Question Banks" to "Question Bank",
    # same key-reuse reasoning as nav.users above.
    UIString("nav.group_learning_management", "Navigation", "Learning Management"),
    UIString("nav.courses", "Navigation", "All Courses"),
    UIString("nav.course_categories", "Navigation", "Course Categories"),
    UIString("nav.courses_add", "Navigation", "Add Course"),
    UIString("nav.course_fields", "Navigation", "Custom Course Fields"),
    UIString("nav.course_groups", "Navigation", "Course Groups"),
    UIString("nav.question_banks", "Navigation", "Question Bank"),
    UIString("nav.assessments", "Navigation", "Assessments"),
    UIString("nav.users", "Navigation", "All Users"),
    UIString("nav.users_create", "Navigation", "Create User"),
    UIString("nav.users_bulk_invite", "Navigation", "Bulk Invite Learners"),
    UIString("nav.users_access", "Navigation", "User Access Management"),
    UIString("nav.profile_fields", "Navigation", "Custom Profile Fields"),
    # New top-level group replacing the old single "Recognition" item
    # (see components/shell/sidebar.tsx's RECOGNITION_SUBMENU) —
    # nav.recognition's default text updated from "Recognition" to
    # "Recognition & Engagement" to become this group's own label, same
    # key-reuse reasoning as nav.users/nav.courses above (this item is
    # shared by org_admin and, via the capability-merge extras, Team
    # Lead too — same href/subItems either way, not a separate page).
    # recognition.tab_* below is now unused (each former tab is its own
    # route) — left in place rather than deleted, to avoid a parity
    # break for any org that already customised that label.
    UIString("nav.recognition", "Navigation", "Recognition & Engagement"),
    UIString("nav.skills_competencies", "Navigation", "Skills & Competencies"),
    UIString("nav.skills_gap_analysis", "Navigation", "Skills Gap Analysis"),
    UIString("nav.badges", "Navigation", "Badges"),
    UIString("nav.certificates", "Navigation", "Certificates"),
    UIString("nav.leaderboards", "Navigation", "Leaderboards"),
    # nav.reports stays unchanged ("Reports") — it's still team_lead's
    # own separate, simpler top-level Reports item (no subItems), same
    # "leave the other role's own item alone" reasoning as nav.courses'
    # comment above. The org_admin side's equivalent item is now
    # "Reports & Analytics" (nav.group_reports_analytics below), with
    # its own 2 NEW sub-item keys — unlike nav.courses/nav.users, there
    # was no existing single-page nav key here to reuse/rename, since
    # the old /reports page had no nav label of its own distinct from
    # team_lead's "Reports" (see page.reports_analytics above, which
    # was only ever this page's heading, never a nav.* key).
    UIString("nav.reports", "Navigation", "Reports"),
    UIString("nav.group_reports_analytics", "Navigation", "Reports & Analytics"),
    UIString("nav.analytics", "Navigation", "Analytics"),
    UIString("nav.all_reports", "Navigation", "All Reports"),
    # New top-level group replacing the old single "Notifications" item
    # (see components/shell/sidebar.tsx's COMMUNICATION_SUBMENU) —
    # nav.notifications' default text updated from "Notifications" to
    # "Communication & Notifications" to become this group's own label
    # (no team_lead item reuses this key, unlike nav.reports, so no
    # collision risk renaming it outright). The 5 former tabs (Email
    # delivery/templates/log, WhatsApp/WhatsApp log — see
    # notifications.tab_* below, now unused by the split pages) each
    # get a new sub-item label key below, same reasoning as
    # RECOGNITION_SUBMENU_LABEL_KEYS before it.
    UIString("nav.notifications", "Navigation", "Communication & Notifications"),
    UIString("nav.email_delivery", "Navigation", "Email Delivery"),
    UIString("nav.email_templates", "Navigation", "Email Templates"),
    UIString("nav.email_log", "Navigation", "Email Log"),
    UIString("nav.whatsapp", "Navigation", "WhatsApp"),
    UIString("nav.whatsapp_log", "Navigation", "WhatsApp Log"),
    UIString("nav.live_classes", "Navigation", "Live Classes"),
    UIString("nav.audit_log", "Navigation", "Audit Logs"),
    UIString("nav.roles", "Navigation", "Roles & Permissions"),
    UIString("nav.billing", "Navigation", "Billing & Payments"),
    UIString("nav.billing_org", "Navigation", "Organization Billing"),
    UIString("nav.billing_course", "Navigation", "Course Billing"),
    UIString("nav.course_coupons", "Navigation", "Course Coupons"),
    UIString("nav.support", "Navigation", "Help & Support"),
    UIString("nav.landing_page", "Navigation", "Landing Page"),
    UIString("nav.org_settings", "Navigation", "Organization Settings"),
    # New top-level sidebar GROUP labels — the org-admin hierarchy
    # restructuring (11 sections) that started with the Branding page;
    # see components/shell/sidebar.tsx's navByRole.org_admin. (Billing &
    # Payments reuses nav.billing above instead of a new key here — that
    # key is also /billing/page.tsx's own heading, so one key keeps both
    # in sync; the other 3 groups don't correspond to any single
    # existing page's own heading, so each gets its own new key.)
    UIString("nav.group_website_appearance", "Navigation", "Website & Appearance"),
    UIString("nav.group_integrations", "Navigation", "Integrations"),
    UIString("nav.group_security_audit", "Navigation", "Security & Audit"),
    # Learner's own left-rail/bottom-tab navigation
    # (components/learner/learner-nav.tsx) — a separate component from
    # the admin-side sidebar above, so its own keys even where the text
    # happens to match (learner_nav.my_courses also drives that page's
    # own Topbar title and the learner course page's "Modules" tab is a
    # different thing — see learn.tab_modules below).
    UIString("learner_nav.home", "Learner navigation", "Home"),
    UIString("learner_nav.my_courses", "Learner navigation", "My Courses"),
    UIString("learner_nav.my_assessments", "Learner navigation", "My Assessments"),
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
        "org, newest first. Written automatically — only an admin with delete access can remove entries.",
    ),
    UIString(
        "page.question_banks_description", "Page descriptions",
        "Reusable pools of quiz questions — build once, import into any quiz module across any course.",
    ),
    UIString(
        "page.billing_description", "Page descriptions",
        "Your organization's current plan and its limits. See \"Org Billing\" below for the actual subscription "
        "payment history and invoices.",
    ),
    UIString(
        "page.billing_org_description", "Page descriptions",
        "Your organization's subscription payments to Riosmart — every checkout attempt, newest first. A GST "
        "invoice is emailed automatically as soon as a payment is confirmed, and you can re-download any of them "
        "here any time.",
    ),
    UIString(
        "page.course_billing_description", "Page descriptions",
        "Every paid-enrolment checkout across your org's courses — who paid, for which course, and which coupon "
        "(if any) they used.",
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
    UIString("course.groups_heading", "Course management", "Group"),
    UIString("course.enrolment_methods_heading", "Course management", "Enrolment methods"),
    UIString("course.gradebook_heading", "Course management", "Gradebook"),
    UIString("course.module_completion_heading", "Course management", "Module completion"),
    UIString("course.quiz_grading_heading", "Course management", "Quiz & video-question grading"),
    UIString("course.change_log_heading", "Course management", "Change log"),
    UIString("course.completes_when_heading", "Course management", "Course completes when…"),
    UIString("course.final_step_certificate_heading", "Course management", "Final step — certificate (optional)"),
    UIString("course.copy_move_heading", "Course management", "Copy / move this course"),
    UIString("course.add_module_button", "Course management", "Add module"),

    # Course-management page: the rest of the Course/Settings/
    # Participants/More tabs' own content (tab labels, stat-tile labels,
    # and section headers above are already covered).
    UIString("course.breadcrumb_courses", "Course management", "Courses"),
    UIString("course.view_course_tooltip_full", "Course management", "Walk through this course exactly like a learner would — module completion, quizzes, locks, certificates — without needing to be assigned. Your own progress never affects any real learner's gradebook or leaderboard."),
    UIString("course.status_published", "Course management", "Published"),
    UIString("course.status_draft", "Course management", "Draft"),
    UIString("course.visible_to_assigned", "Course management", "Visible to assigned learners"),
    UIString("course.hidden_from_all", "Course management", "Hidden from every learner"),
    UIString("course.closed_notice", "Course management", "This course closed on {date} — no new assignments or learner progress."),
    UIString("course.modules_heading", "Course management", "Modules ({count})"),
    UIString("course.new_module_placeholder", "Course management", "New module title"),
    UIString("course.remove_module_confirm", "Course management", "Remove this module?"),
    UIString("course.completes_mode_any", "Course management", "Any one"),
    UIString("course.completes_mode_all", "Course management", "All"),
    UIString("course.completes_is", "Course management", "is"),
    UIString("course.completes_are", "Course management", "are"),
    UIString("course.completes_selected_summary", "Course management", "{mode} of {count} selected module(s) {verb} done"),
    UIString("course.completes_every_module", "Course management", "Every module in the course is done"),
    UIString("course.sequential_unlock_note", "Course management", "· modules unlock one at a time, in order"),
    UIString("course.change_under_more_tab", "Course management", "Change this under the More tab."),
    UIString("course.issue_cert_label", "Course management", "Issue a certificate when the course is completed"),
    UIString("course.cert_template_label", "Course management", "Template"),
    UIString("course.cert_select_placeholder", "Course management", "Select…"),
    UIString("course.cert_name_label", "Course management", "Certification name"),
    UIString("course.cert_learner_sees_note", "Course management", "A learner only sees this on their Progress page once every required module is done — never before."),
    UIString("course.badge_on_completion_label", "Course management", "Badge on completing this course"),
    UIString("course.course_name_label", "Course management", "Course name"),
    UIString("course.description_label", "Course management", "Description"),
    UIString("course.description_placeholder", "Course management", "What's this course about?"),
    UIString("course.category_label", "Course management", "Category"),
    UIString("course.instructor_set_note", "Course management", "This course's Instructor(s) are set from the Participants tab, not here — see the Instructor/Learner toggle next to each person's name."),
    UIString("course.cover_choose_note", "Course management", "Choose or remove an image, then click Save below — nothing is uploaded or deleted until you do."),
    UIString("course.remove_button", "Course management", "Remove"),
    UIString("course.no_cover_note", "Course management", "No cover image yet — shown on the course card and preview."),
    UIString("course.upload_image_button", "Course management", "Upload image"),
    UIString("course.replace_image_button", "Course management", "Replace image"),
    UIString("course.cover_not_saved_note", "Course management", "Not saved yet — click Save below to apply."),
    UIString("course.opens_date_label", "Course management", "Opens / create date *"),
    UIString("course.closes_date_label", "Course management", "Closes (optional)"),
    UIString("course.date_rule_note", "Course management", "The open date can't be in the past, and a close date (if set) must be later than it."),
    UIString("course.due_date_hint", "Course management", "Click a due date to set a personal one for that learner · * = personal override"),
    UIString("course.notify_whatsapp_button", "Course management", "Notify via WhatsApp"),
    # The Participants tab's action row collapsed Bulk enrol/Bulk
    # unenrol/Assign into one "Enroll user/team" dropdown — this key is
    # now that dropdown's own trigger button (it used to be the
    # standalone Assign button, with a "({count} teams)" suffix that's
    # gone now there's no per-button count to show).
    UIString("course.assign_teams_button", "Course management", "Enroll user/team"),
    UIString("course.assign_menu_item", "Course management", "Assign team/user"),
    UIString("course.no_one_enrolled", "Course management", "No one's enrolled yet — assign a team or a learner above."),
    UIString("course.via_team_fallback", "Course management", "via team"),
    UIString("course.via_org_admin", "Course management", "Org Admin"),
    UIString("course.via_course_instructor", "Course management", "Course Instructor"),
    UIString("course.via_assigned_directly", "Course management", "assigned directly"),
    UIString("course.role_learner", "Course management", "Learner"),
    UIString("course.role_instructor", "Course management", "Instructor"),
    UIString("course.remove_participant_tooltip", "Course management", "Remove from this course"),
    UIString("course.remove_participant_confirm", "Course management", "Remove {name} from this course? Their account isn't deleted — only their enrolment here."),
    UIString("course.status_active", "Course management", "Active"),
    UIString("course.status_suspended", "Course management", "Suspended"),
    UIString("course.suspend_tooltip", "Course management", "Suspend from this course"),
    UIString("course.suspend_modal_title", "Course management", "Suspend {name} from this course"),
    UIString("course.suspend_from_label", "Course management", "Suspend from"),
    UIString("course.suspend_until_label", "Course management", "Until (optional)"),
    UIString("course.suspend_until_hint", "Course management", "Leave blank to suspend indefinitely, until you end it yourself."),
    UIString("course.suspend_submit_button", "Course management", "Suspend"),
    UIString("course.suspend_cancel_button", "Course management", "Cancel"),
    UIString("course.unsuspend_button", "Course management", "End suspension now"),
    UIString("course.unsuspend_confirm", "Course management", "End {name}'s suspension on this course now?"),
    UIString("course.suspend_history_heading", "Course management", "Suspension history on this course"),
    UIString("course.suspend_history_empty", "Course management", "No suspensions on this course yet."),
    UIString("course.suspend_history_row_ongoing", "Course management", "Since {from} — ongoing"),
    UIString("course.suspend_history_row_closed", "Course management", "{from} – {until}"),
    UIString("course.suspend_generic_error", "Course management", "Couldn't update the suspension — check the dates and try again."),
    UIString("course.reset_button", "Course management", "Reset"),
    UIString("course.no_due_date", "Course management", "No due date"),
    UIString("course.done_badge", "Course management", "Done"),
    UIString("course.select_none", "Course management", "Select none"),
    UIString("course.select_all", "Course management", "Select all"),
    UIString("course.condition_note", "Course management", "Condition: Activity completion — choose which modules the course completes on."),
    UIString("course.add_modules_first_note", "Course management", "Add modules under the Course tab first."),
    UIString("course.unchecked_note", "Course management", "Leaving every module unchecked means the course completes once all of them are done."),
    UIString("course.condition_requires_label", "Course management", "Condition requires:"),
    UIString("course.mode_all_option", "Course management", "ALL selected modules to be completed"),
    UIString("course.mode_any_option", "Course management", "ANY selected module to be completed"),
    UIString("course.lock_modules_label", "Course management", "Lock modules in order"),
    UIString("course.lock_modules_note", "Course management", "A learner must finish each module before the next one (by the order under the Course tab) unlocks."),
    UIString("course.pass_mark_label", "Course management", "Gradebook pass mark"),
    UIString("course.pass_mark_note", "Course management", "The weighted course grade (Grades tab) must reach this to show as Passed. Set a module's own weight under its editor on the Course tab."),
    UIString("course.prerequisite_label", "Course management", "Prerequisite courses"),
    UIString("course.prerequisite_note", "Course management", "A learner can't start this course until every course picked here is 100% complete. They'll see it on their course list, locked, with the reason shown."),
    UIString("course.no_other_courses", "Course management", "No other courses in this organization yet."),
    UIString("course.duplicate_move_note", "Course management", "Duplicate makes an exact copy here (same modules, restrictions, grading, real files) as a new draft — good for a new category or cohort. Export downloads its configuration as a file for another org/environment; real files aren't included there, so re-upload them after importing."),
    UIString("course.duplicate_button", "Course management", "Duplicate"),
    UIString("course.duplicating", "Course management", "Duplicating…"),
    UIString("course.export_button", "Course management", "Export"),
    UIString("course.exporting", "Course management", "Exporting…"),
    UIString("course.export_error", "Course management", "Couldn't export this course."),
    UIString("course.danger_zone_heading", "Course management", "Danger zone"),
    UIString("course.danger_zone_note", "Course management", "Deleting a course removes it for every assigned learner — their progress, attempts, and certificates on it are gone too. This can't be undone."),
    UIString("course.delete_course_button", "Course management", "Delete course"),
    UIString("course.delete_confirm_template", "Course management", 'Delete "{title}" permanently? This can\'t be undone.'),
    UIString("course.notify_launch_heading", "Course management", 'Notify about "{title}"'),
    UIString("course.notify_launch_helper", "Course management", "Tells recipients this course has launched, with a link to view it."),
    UIString("course.notify_course_option_label", "Course management", "This course's enrolled users"),
    UIString("course.course_name_empty_error", "Course management", "Course name can't be empty."),
    UIString("course.pick_open_date_error", "Course management", "Pick an open/create date."),

    # Enrolment methods panel (Participants tab)
    UIString("course.enrol_manual_note", "Course management", "Manual is always available — assign any user or team with the button below, regardless of what's set here. Self and paid enrolment are additional, optional ways in."),
    UIString("course.enrol_self_title", "Course management", "Self enrolment"),
    UIString("course.enrol_self_desc", "Course management", "A learner can enrol themselves — an open course, optionally restricted below."),
    UIString("course.enrol_restrict_countries_label", "Course management", "Restrict to countries (optional — blank = anyone)"),
    UIString("course.enrol_country_placeholder", "Course management", "e.g. India"),
    UIString("course.enrol_add_button", "Course management", "Add"),
    UIString("course.enrol_require_course_label", "Course management", "Require a completed course first (optional)"),
    UIString("course.enrol_no_requirement_option", "Course management", "-- No requirement --"),
    UIString("course.enrol_paid_title", "Course management", "Paid enrolment"),
    UIString("course.enrol_paid_desc", "Course management", "A learner enrols after paying, via Razorpay Checkout."),
    UIString("course.enrol_price_label", "Course management", "Price (₹)"),
    UIString("course.enrol_price_required_error", "Course management", "Set a price before turning paid enrolment on."),
    UIString("course.enrol_save_button", "Course management", "Save enrolment settings"),

    # Group panel (course's own More tab)
    UIString("course.groups_desc", "Course management", 'Split enrolled learners into sub-groups — e.g. "Batch A", "Morning cohort" — to scope reporting, gate a module to just that group (module restrictions, below), or give the group its own due date.'),
    UIString("course.groups_none_yet", "Course management", "No groups yet — add one below."),
    UIString("course.group_new_name_placeholder", "Course management", "New group name, e.g. Batch A"),
    UIString("course.group_add_button", "Course management", "Add group"),
    UIString("course.group_delete_tooltip", "Course management", "Delete group"),
    UIString("course.group_delete_confirm", "Course management", 'Delete "{name}"? Any module restriction or due date tied to it stops applying.'),
    UIString("course.group_member_count", "Course management", "{count} member(s)"),
    UIString("course.group_done_button", "Course management", "Done"),
    UIString("course.group_edit_members_button", "Course management", "Edit members"),
    UIString("course.group_no_one_enrolled", "Course management", "No one's enrolled in this course yet."),
    UIString("course.group_due_date_label", "Course management", "Group due date"),
    UIString("course.group_due_date_note", "Course management", "Applies to every member without their own personal due-date override."),
    UIString("course.group_clear_button", "Course management", "Clear"),

    # Activity log panel (Activity tab)
    UIString("course.activity_desc", "Course management", "Every save on this course — its own settings and every module's content, files, quiz questions, and restrictions — who made it and when. Changes apply immediately; this is a record, not a draft/undo."),
    UIString("course.activity_col_when", "Course management", "When"),
    UIString("course.activity_col_who", "Course management", "Who"),
    UIString("course.activity_col_what", "Course management", "What"),
    UIString("course.activity_none_yet", "Course management", "No changes logged yet."),

    # Gradebook table (Grades tab)
    UIString("course.gradebook_module_count", "Course management", "({count} graded module(s))"),
    UIString("course.gradebook_pass_mark_label", "Course management", "Pass mark: {pct}%"),
    UIString("course.gradebook_no_graded_modules", "Course management", 'No graded modules yet — add a Quiz module, or turn on "Require a grade" on a SCORM module, to start building a weighted course grade here.'),
    UIString("course.gradebook_no_one_enrolled", "Course management", "No one's enrolled yet."),
    UIString("course.gradebook_col_learner", "Course management", "Learner"),
    UIString("course.gradebook_col_graded", "Course management", "Graded"),
    UIString("course.gradebook_col_weighted_grade", "Course management", "Weighted grade"),
    UIString("course.gradebook_col_status", "Course management", "Status"),
    UIString("course.gradebook_graded_of", "Course management", "{graded} of {total}"),
    UIString("course.gradebook_not_graded_yet", "Course management", "Not graded yet"),
    UIString("course.gradebook_passed", "Course management", "Passed"),
    UIString("course.gradebook_below_pass_mark", "Course management", "Below pass mark"),

    # Module progress matrix (Grades tab)
    UIString("course.matrix_learner_count", "Course management", "({count} learner(s))"),
    UIString("course.matrix_add_module_note", "Course management", "Add a module to this course to see completion here."),
    UIString("course.matrix_no_one_enrolled", "Course management", "No one's enrolled yet."),
    UIString("course.matrix_col_learner", "Course management", "Learner"),
    UIString("course.matrix_col_course", "Course management", "Course"),
    UIString("course.matrix_required_suffix", "Course management", " (required)"),
    UIString("course.matrix_optional_suffix", "Course management", " (optional)"),
    UIString("course.matrix_score_breakdown_tooltip", "Course management", "{score}% — click for the question-by-question breakdown"),
    UIString("course.matrix_completed_tooltip", "Course management", "Completed"),
    UIString("course.matrix_completed_score_tooltip", "Course management", "Completed — {score}%"),
    UIString("course.matrix_course_completed_tooltip", "Course management", "Course completed"),

    # Quiz & video-question grading (Grades tab)
    UIString("course.quiz_grading_count", "Course management", "({shown}{of_total})"),
    UIString("course.quiz_grading_of_total", "Course management", " of {total}"),
    UIString("course.quiz_grading_all_modules_option", "Course management", "All modules"),
    UIString("course.quiz_grading_none_yet", "Course management", "No quiz or in-video question has been submitted on this course yet."),
    UIString("course.quiz_grading_no_submissions", "Course management", "No submissions for this module yet."),
    UIString("course.quiz_grading_marks_suffix", "Course management", "mark(s)"),
    UIString("course.quiz_grading_answered_label", "Course management", "Answered:"),
    UIString("course.quiz_grading_no_answer", "Course management", "— no answer —"),
    UIString("course.quiz_grading_correct_answer_label", "Course management", "Correct answer:"),
    UIString("course.quiz_grading_passed", "Course management", "Passed"),
    UIString("course.quiz_grading_failed", "Course management", "Failed"),
    UIString("course.quiz_grading_extra_tooltip", "Course management", "Extra attempts granted to this learner on this module"),
    UIString("course.quiz_grading_extra_badge", "Course management", "+{count} extra"),
    UIString("course.quiz_grading_grant_tooltip", "Course management", "Grant this learner one more attempt on this module"),
    UIString("course.quiz_grading_grant_button", "Course management", "attempt"),
    UIString("course.quiz_grading_revoke_tooltip", "Course management", "Revoke the extra attempts granted to this learner on this module"),
    UIString("course.quiz_grading_marks_summary", "Course management", "{earned}/{total} marks"),

    # Assign-course modal
    UIString("course.assign_modal_title_bulk", "Course management", "Assign {count} courses"),
    UIString("course.assign_modal_title_single", "Course management", "Assign course"),
    UIString("course.assign_modal_done_heading", "Course management", "Assigned"),
    UIString("course.assign_modal_done_summary_bulk", "Course management", "{count} courses"),
    UIString("course.assign_modal_done_summary", "Course management", "{what} now assigned to {count} recipient(s)."),
    UIString("course.assign_modal_course_label", "Course management", "Course"),
    UIString("course.assign_modal_teams_tab", "Course management", "Teams"),
    UIString("course.assign_modal_individuals_tab", "Course management", "Individuals"),
    UIString("course.assign_modal_no_teams", "Course management", "No teams yet."),
    UIString("course.assign_modal_no_learners", "Course management", "No learners yet."),
    UIString("course.assign_modal_due_date_label", "Course management", "Due date (optional)"),
    UIString("course.assign_modal_remove_user", "Course management", "Remove {name}"),
    UIString("course.assign_modal_search_placeholder", "Course management", "Search by name or email…"),
    UIString("course.assign_modal_no_search_matches", "Course management", "No matching learners."),
    UIString("course.assign_modal_role_label", "Course management", "Assign role"),
    UIString("course.assign_modal_role_learner", "Course management", "Learner"),
    UIString("course.assign_modal_role_teacher", "Course management", "Teacher"),
    UIString("course.assign_modal_assigning", "Course management", "Assigning…"),
    UIString("course.assign_modal_assign_button", "Course management", "Assign to {count} {unit}"),
    UIString("course.assign_modal_unit_team", "Course management", "team(s)"),
    UIString("course.assign_modal_unit_learner", "Course management", "learner(s)"),

    # WhatsApp notify modal
    UIString("course.whatsapp_sent_summary", "Course management", "Sent {sent}, failed {failed}, skipped {skipped} (no usable phone number)."),
    UIString("course.whatsapp_send_to_label", "Course management", "Send to"),
    UIString("course.whatsapp_all_users_option", "Course management", "All active users in the org"),
    UIString("course.whatsapp_one_team_option", "Course management", "One team"),
    UIString("course.whatsapp_no_teams_suffix", "Course management", " (no teams yet)"),
    UIString("course.whatsapp_choose_team_option", "Course management", "Choose a team…"),
    UIString("course.whatsapp_check_recipients_button", "Course management", "Check recipients"),
    UIString("course.whatsapp_checking", "Course management", "Checking…"),
    UIString("course.whatsapp_recipient_user", "Course management", "user"),
    UIString("course.whatsapp_recipient_users", "Course management", "users"),
    UIString("course.whatsapp_will_be_messaged", "Course management", "will be messaged."),
    UIString("course.whatsapp_no_phone_note", "Course management", " {count} of them have no phone number on file and will be skipped."),
    UIString("course.whatsapp_cancel_button", "Course management", "Cancel"),
    UIString("course.whatsapp_send_button", "Course management", "Send WhatsApp notification"),
    UIString("course.whatsapp_sending", "Course management", "Sending…"),
    UIString("course.whatsapp_send_error", "Course management", "Couldn't send — try again."),

    # Announcements admin panel + comment thread (Announcements tab)
    UIString("course.announce_no_permission", "Course management", "Only an Org Admin or this course's own Instructor can post, edit, hide, or delete announcements."),
    UIString("course.announce_new_button", "Course management", "New announcement"),
    UIString("course.announce_title_placeholder", "Course management", "Title"),
    UIString("course.announce_body_placeholder", "Course management", "Announcement text"),
    UIString("course.announce_post_button", "Course management", "Post"),
    UIString("course.announce_cancel_button", "Course management", "Cancel"),
    UIString("course.announce_none_yet", "Course management", "No announcements yet."),
    UIString("course.announce_hidden_badge", "Course management", "Hidden"),
    UIString("course.announce_unhide_tooltip", "Course management", "Unhide"),
    UIString("course.announce_hide_tooltip", "Course management", "Hide"),
    UIString("course.announce_edit_tooltip", "Course management", "Edit"),
    UIString("course.announce_comments_off_tooltip", "Course management", "Turn off comments"),
    UIString("course.announce_comments_on_tooltip", "Course management", "Turn on comments"),
    UIString("course.announce_delete_tooltip", "Course management", "Delete"),
    UIString("course.announce_unknown_author", "Course management", "Unknown"),
    UIString("course.announce_save_button", "Course management", "Save"),
    UIString("course.announce_delete_confirm", "Course management", "Delete this announcement permanently?"),
    UIString("course.announce_delete_button", "Course management", "Delete"),
    UIString("course.announce_comment_no_comments", "Course management", "No comments yet"),
    UIString("course.announce_comment_count", "Course management", "{count} comment(s)"),
    UIString("course.announce_comments_off_badge", "Course management", "Comments off"),
    UIString("course.announce_comment_staff_badge", "Course management", "Staff"),
    UIString("course.announce_comment_unknown_author", "Course management", "Unknown"),
    UIString("course.announce_comment_placeholder", "Course management", "Write a comment…"),
    UIString("course.announce_comments_off_note", "Course management", "Comments are turned off for this announcement."),
    UIString("course.announce_comment_delete_tooltip", "Course management", "Delete comment"),

    # Reviews admin panel (Reviews tab)
    UIString("course.reviews_none_yet", "Course management", "No reviews yet for this course."),
    UIString("course.reviews_edit_tooltip", "Course management", "Edit text"),
    UIString("course.reviews_delete_tooltip", "Course management", "Delete"),
    UIString("course.reviews_save_button", "Course management", "Save"),
    UIString("course.reviews_cancel_button", "Course management", "Cancel"),
    UIString("course.reviews_delete_confirm", "Course management", "Delete this review permanently?"),
    UIString("course.reviews_delete_button", "Course management", "Delete"),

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
    # "More"'s own dropdown items (see MORE_SUBMENU in courses/[id]/page.tsx)
    UIString("course.tab_completion_rules", "Course management", "Course completion rule"),
    UIString("course.tab_duplicate_export", "Course management", "Course duplicate/export"),
    UIString("course.tab_groups", "Course management", "Groups"),
    # Bulk enrolment via CSV (components/shell/courses/bulk-enrol-csv-modal.tsx)
    # — Moodle-style column mapping, matches EXISTING org users only.
    # bulk_enrol_button is now a menu item under the "Enroll user/team"
    # dropdown (course.assign_teams_button), not a standalone button —
    # bulk_enrol_title stays "Bulk enrol via CSV" as the dialog's own
    # heading, which still describes what the dialog does.
    UIString("course.bulk_enrol_button", "Course management", "Bulk Enrolment"),
    UIString("course.bulk_enrol_title", "Course management", "Bulk enrol via CSV"),
    UIString("course.bulk_enrol_file_label", "Course management", "File location"),
    UIString("course.bulk_enrol_drop_hint", "Course management", "You can drag and drop a CSV file here to add it."),
    UIString("course.bulk_enrol_choose_file", "Course management", "Choose a file..."),
    UIString("course.bulk_enrol_not_csv_error", "Course management", "That doesn't look like a .csv file."),
    UIString("course.bulk_enrol_separator_label", "Course management", "CSV separator"),
    UIString("course.bulk_enrol_separator_comma", "Course management", "Comma ( , )"),
    UIString("course.bulk_enrol_separator_semicolon", "Course management", "Semicolon ( ; )"),
    UIString("course.bulk_enrol_separator_tab", "Course management", "Tab"),
    UIString("course.bulk_enrol_separator_pipe", "Course management", "Pipe ( | )"),
    UIString("course.bulk_enrol_encoding_label", "Course management", "Encoding"),
    UIString("course.bulk_enrol_enclosure_label", "Course management", "CSV enclosure"),
    UIString("course.bulk_enrol_mappings_heading", "Course management", "Mappings"),
    UIString("course.bulk_enrol_mappings_hint", "Course management", "Set up what each column of your CSV means before you upload it, or upload first and we'll detect the column count for you."),
    UIString("course.bulk_enrol_column_label", "Course management", "Column {n}"),
    UIString("course.bulk_enrol_add_column_button", "Course management", "Add column"),
    UIString("course.bulk_enrol_remove_column_tooltip", "Course management", "Remove column"),
    UIString("course.bulk_enrol_field_none", "Course management", "None"),
    UIString("course.bulk_enrol_field_username", "Course management", "Username"),
    UIString("course.bulk_enrol_field_email", "Course management", "Email"),
    UIString("course.bulk_enrol_field_country", "Course management", "Country"),
    UIString("course.bulk_enrol_field_role", "Course management", "Role"),
    UIString("course.bulk_enrol_field_group", "Course management", "Group"),
    UIString("course.bulk_enrol_need_identifier_hint", "Course management", "Map at least one column to Username or Email so rows can be matched to a user."),
    UIString("course.bulk_enrol_group_hint", "Course management", "Matched by exact name (not case-sensitive) against this course's own existing groups: {names}."),
    UIString("course.bulk_enrol_no_groups_hint", "Course management", "This course has no groups yet — add one first (course's own \"More\" tab) if you want this column to assign one."),
    UIString("course.bulk_enrol_submit_button", "Course management", "Enrol learners"),
    UIString("course.bulk_enrol_uploading", "Course management", "Enrolling…"),
    UIString("course.bulk_enrol_generic_error", "Course management", "Couldn't enrol from this file — check it over and try again."),
    UIString("course.bulk_enrol_done_heading", "Course management", "{count} learner(s) enrolled"),
    UIString("course.bulk_enrol_done_teachers", "Course management", "{count} of them promoted to Teacher"),
    UIString("course.bulk_enrol_done_grouped", "Course management", "{count} of them added to a group"),
    UIString("course.bulk_enrol_skipped_heading", "Course management", "{count} row(s) skipped"),
    UIString("course.bulk_enrol_skipped_row", "Course management", "Row {row}"),
    UIString("course.bulk_enrol_groups_not_found_heading", "Course management", "{count} row(s) enrolled without a group"),
    UIString("course.bulk_enrol_groups_not_found_row", "Course management", "Row {row}: no group named \"{name}\" on this course"),
    UIString("course.bulk_enrol_close_button", "Course management", "Done"),
    UIString("course.bulk_enrol_intro_hint", "Course management", "Choose a CSV of people already in your org — after it loads, map each column to Username, Email, Country, Role or Group below. Rows matching an existing user (by whichever of Username/Email you mapped) get enrolled; everything else is skipped and listed below."),
    UIString("course.bulk_enrol_email_sent_hint", "Course management", "A summary of this import has been emailed to you."),
    UIString("course.bulk_enrol_enrolled_heading", "Course management", "{count} enrolled"),
    UIString("course.bulk_enrol_teacher_tag", "Course management", "Teacher"),
    UIString("course.bulk_enrol_group_tag", "Course management", "added to {name}"),

    # Bulk UNenrolment via CSV (components/shell/courses/bulk-unenrol-csv-modal.tsx)
    # — same mapping/CSV-shape UI as bulk enrol above (and deliberately
    # reuses that feature's generic strings: file/separator/encoding/
    # enclosure labels, the Mappings panel, field names, the
    # need-identifier/email-sent hints, Done/skipped-row text — none of
    # those mention enrolling either way). Only what's specific to
    # REMOVING someone gets its own key here.
    # Same change as bulk_enrol_button above — now a dropdown menu item,
    # not a standalone button; bulk_unenrol_title keeps describing the
    # dialog itself.
    UIString("course.bulk_unenrol_button", "Course management", "Bulk Unenrolment"),
    UIString("course.bulk_unenrol_title", "Course management", "Bulk unenrol via CSV"),
    UIString("course.bulk_unenrol_intro_hint", "Course management", "Choose a CSV of people already in your org — after it loads, map each column to Username, Email or Country below. Rows matching a user directly enrolled in this course get removed (along with any group membership/due-date override on this course); everything else is skipped and listed below."),
    UIString("course.bulk_unenrol_submit_button", "Course management", "Unenrol learners"),
    UIString("course.bulk_unenrol_uploading", "Course management", "Unenrolling…"),
    UIString("course.bulk_unenrol_generic_error", "Course management", "Couldn't unenrol from this file — check it over and try again."),
    UIString("course.bulk_unenrol_done_heading", "Course management", "{count} learner(s) removed"),
    UIString("course.bulk_unenrol_removed_heading", "Course management", "{count} removed"),
    # Org Admin's "preview as a learner" page
    # (.../courses/[id]/preview/page.tsx) — reuses learn.tab_modules/
    # learn.tab_quiz/course.tab_reviews for its matching tabs (identical
    # English text); only "AI summary" is unique to this page.
    UIString("course_preview.tab_summary", "Course preview", "AI summary"),
    # Notifications page tabs (components/shell/notifications/*)
    UIString("notifications.tab_smtp", "Notifications tabs", "Email delivery"),
    UIString("notifications.tab_templates", "Notifications tabs", "Email templates"),
    UIString("notifications.tab_log", "Notifications tabs", "Email log"),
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
    UIString("settings.billing_details", "Org Settings", "Organization details"),
    UIString("settings.razorpay_gateway", "Org Settings", "Payment gateway (Razorpay)"),
    UIString("settings.language_customisation", "Org Settings", "Language customisation"),
    UIString("settings.live_classes_heading", "Org Settings", "Live Classes (BigBlueButton / Zoom)"),
    UIString("settings.bigbluebutton_heading", "Org Settings", "BigBlueButton"),
    UIString("settings.zoom_heading", "Org Settings", "Zoom (Server-to-Server OAuth app)"),
    UIString("settings.danger_zone", "Org Settings", "Danger zone"),
    # Org Settings sidebar submenu (WordPress-admin-style sub-items under
    # the "Org Settings" nav item) — short labels, separate from the
    # longer in-page section headings above.
    UIString("nav.settings_general", "Org Settings", "General Settings"),
    # Replaces nav.settings_billing (same /settings/billing route, now
    # under the "Organization Settings" sidebar group instead of its own
    # Billing concept — org-wide subscription/course payments live under
    # "Billing & Payments" > Organization/Course Billing instead, see
    # nav.billing_org/nav.billing_course above).
    UIString("nav.settings_org_details", "Org Settings", "Organization Details"),
    UIString("nav.settings_payment_gateway", "Org Settings", "Payment Gateway Configuration"),
    # This is the Zoom/BBB API-credentials settings page, not the actual
    # Live Classes feature (nav.live_classes) — relabeled to disambiguate
    # since both used to say plain "Live Classes".
    UIString("nav.settings_live_classes", "Org Settings", "Live Class Integration"),
    UIString("nav.settings_language", "Org Settings", "Language & Localization"),
    UIString("nav.settings_danger_zone", "Org Settings", "Danger Zone"),
    UIString("nav.settings_branding", "Org Settings", "Branding"),
    # Branding page (app/[org]/(dashboard)/settings/branding/page.tsx) —
    # its 7 sub-tabs, matching the reference screenshots that drove this
    # feature. Per-field labels inside each tab are deliberately NOT in
    # this registry (same as DangerZoneCard's copy above) — only the
    # tab names themselves, since those are also reused as sidebar/tab
    # navigation labels.
    UIString("settings.branding_heading", "Org Settings", "Branding"),
    UIString("settings.branding_see_sign_in_page", "Org Settings", "See the sign-in page"),
    UIString("settings.branding_tab_logo_colour", "Org Settings", "Logo and colour"),
    UIString("settings.branding_tab_font_size", "Org Settings", "Font and size"),
    UIString("settings.branding_tab_menu_footer", "Org Settings", "Menu and footer"),
    UIString("settings.branding_tab_sign_in", "Org Settings", "Sign-in page"),
    UIString("settings.branding_tab_registration", "Org Settings", "Registration page"),
    UIString("settings.branding_tab_logo_banner_layout", "Org Settings", "Logo and banner layout"),
    UIString("settings.branding_tab_pattern", "Org Settings", "Pattern"),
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
    UIString("learner_home.install_banner_title", "Learner Home", "Get RioLMS on your phone"),
    UIString(
        "learner_home.install_banner_subtitle", "Learner Home",
        "Opens full screen like any app, straight from your home screen.",
    ),
    UIString("learner_home.install_banner_button", "Learner Home", "Install"),
    UIString("learner_home.install_success_toast", "Learner Home", "RioLMS installed on this device."),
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

    # Referral card (learn/progress/page.tsx's Leaderboard tab) — see referral_service.py
    UIString("learner_progress.referral_title", "Learner Progress", "Refer & earn"),
    UIString("learner_progress.referral_subtitle", "Learner Progress", "Share your code — earn {points} points on the leaderboard every time someone joins using it."),
    UIString("learner_progress.referral_subtitle_no_points", "Learner Progress", "Share your code with people joining this organisation."),
    UIString("learner_progress.referral_copy", "Learner Progress", "Copy"),
    UIString("learner_progress.referral_copied", "Learner Progress", "Copied!"),
    UIString("learner_progress.referral_count", "Learner Progress", "{count} people joined"),
    UIString("learner_progress.referral_points_earned", "Learner Progress", "{points} points earned"),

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
    # Custom Course Fields (components/shell/courses/custom-course-fields-card.tsx)
    # — same card as Custom Profile Fields, reusing most of its
    # users_admin.* strings (the type picker, add/cancel/required, etc.)
    # since the form is identical; just these few course-specific ones.
    UIString("admin_courses.custom_fields_title", "Admin Courses", "Custom course fields"),
    UIString(
        "admin_courses.custom_fields_desc", "Admin Courses",
        "Extra questions asked on the Add Course form, beyond the built-in fields.",
    ),
    UIString("admin_courses.custom_field_label_placeholder", "Admin Courses", "e.g. Vendor"),
    UIString("admin_courses.custom_field_shortname_placeholder", "Admin Courses", "e.g. vendor"),
    UIString("admin_courses.no_custom_fields", "Admin Courses", "No custom fields yet."),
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

    # Course Groups — app/[org]/(dashboard)/course-groups/page.tsx, the
    # new org-wide page. The per-course "Groups" tab's own strings
    # (inside a single course's page) are untouched and live elsewhere
    # (users_admin.managed_teams_* etc. nearby share nothing with this).
    UIString("course_groups.page_description", "Course Groups", "Every learner group across the org, and which course (if any) each one is currently assigned to."),
    UIString("course_groups.new_group", "Course Groups", "New group"),
    UIString("course_groups.name_placeholder", "Course Groups", "Group name"),
    UIString("course_groups.independent_option", "Course Groups", "Not assigned to a course"),
    UIString("course_groups.create_group", "Course Groups", "Create group"),
    UIString("course_groups.creating", "Course Groups", "Creating…"),
    UIString("course_groups.create_error", "Course Groups", "Couldn't create this group — try again."),
    UIString("course_groups.loading", "Course Groups", "Loading groups…"),
    UIString("course_groups.member_count", "Course Groups", "{count} members"),
    UIString("course_groups.delete_confirm", "Course Groups", "Delete this group?"),
    UIString("course_groups.delete_tooltip", "Course Groups", "Delete group"),
    UIString("course_groups.no_groups_yet", "Course Groups", "No course groups yet — create one above."),

    # Assessments — Independent Assessment Management System, Phase 4
    # admin UI (app/[org]/(dashboard)/assessments/{page,add,[id]}.tsx).
    # "assessments.*" = All Assessments list page; "admin_assessments.*"
    # = the builder/assignments/attempts detail-page tabs — split the
    # same way admin_courses.* covers both the list and the editor.
    UIString("nav.assessments_add", "Navigation", "Add Assessment"),
    UIString("assessments.page_description", "Assessments", "Build reusable tests — question bank, settings and pass/fail rules — independent of any one course."),
    UIString("assessments.new_button", "Assessments", "New Assessment"),
    UIString("assessments.col_name", "Assessments", "Name"),
    UIString("assessments.col_status", "Assessments", "Status"),
    UIString("assessments.col_marks", "Assessments", "Marks"),
    UIString("assessments.col_questions", "Assessments", "Questions"),
    UIString("assessments.col_category", "Assessments", "Category"),
    UIString("assessments.status_draft", "Assessments", "Draft"),
    UIString("assessments.status_published", "Assessments", "Published"),
    UIString("assessments.status_archived", "Assessments", "Archived"),
    UIString("assessments.loading", "Assessments", "Loading assessments…"),
    UIString("assessments.load_error", "Assessments", "Couldn't load assessments — try again."),
    UIString("assessments.empty", "Assessments", "No assessments yet — create your first one."),
    UIString("assessments.no_category", "Assessments", "No category"),
    UIString("assessments.action_edit", "Assessments", "Edit"),
    UIString("assessments.action_publish", "Assessments", "Publish"),
    UIString("assessments.action_archive", "Assessments", "Archive"),
    UIString("assessments.action_delete", "Assessments", "Delete"),
    UIString("assessments.delete_confirm", "Assessments", "Delete this assessment? This can't be undone."),
    UIString("assessments.publish_error", "Assessments", "Couldn't publish this assessment — try again."),
    UIString("assessments.archive_error", "Assessments", "Couldn't archive this assessment — try again."),
    UIString("assessments.delete_error", "Assessments", "Couldn't delete this assessment — try again."),

    UIString("admin_assessments.back_to_assessments", "Assessments", "Back to All Assessments"),
    UIString("admin_assessments.name_placeholder", "Assessments", "Assessment name"),
    UIString("admin_assessments.description_placeholder", "Assessments", "Description (optional)"),
    UIString("admin_assessments.instructions_placeholder", "Assessments", "Instructions shown to the learner before they start (optional)"),
    UIString("admin_assessments.category_label", "Assessments", "Category"),
    UIString("admin_assessments.no_category_option", "Assessments", "No category"),
    UIString("admin_assessments.settings_heading", "Assessments", "Assessment Settings"),
    UIString("admin_assessments.passing_marks_label", "Assessments", "Passing marks"),
    UIString("admin_assessments.duration_label", "Assessments", "Duration (minutes, blank = untimed)"),
    UIString("admin_assessments.max_attempts_label", "Assessments", "Maximum attempts"),
    UIString("admin_assessments.negative_marking_label", "Assessments", "Negative marking"),
    UIString("admin_assessments.negative_marks_per_wrong_label", "Assessments", "Marks deducted per wrong answer"),
    UIString("admin_assessments.shuffle_questions_label", "Assessments", "Shuffle questions for each attempt"),
    UIString("admin_assessments.result_visibility_label", "Assessments", "Show result to learner"),
    UIString("admin_assessments.result_visibility_immediate", "Assessments", "Immediately after submit"),
    UIString("admin_assessments.result_visibility_later", "Assessments", "Only after admin review"),
    UIString("admin_assessments.allow_answer_review_label", "Assessments", "Let learners review their answers after the result is shown"),
    UIString("admin_assessments.multi_attempt_rule_label", "Assessments", "If attempted more than once, count"),
    UIString("admin_assessments.multi_attempt_highest", "Assessments", "Highest score"),
    UIString("admin_assessments.multi_attempt_latest", "Assessments", "Latest attempt"),
    UIString("admin_assessments.multi_attempt_first", "Assessments", "First attempt"),
    UIString("admin_assessments.cert_template_label", "Assessments", "Certificate on pass"),
    UIString("admin_assessments.no_cert_option", "Assessments", "No certificate"),
    UIString("admin_assessments.skills_label", "Assessments", "Credit these skills on pass"),
    UIString("admin_assessments.questions_heading", "Assessments", "Questions"),
    UIString("admin_assessments.total_marks_label", "Assessments", "Total marks"),
    UIString("admin_assessments.add_question", "Assessments", "Add question"),
    UIString("admin_assessments.import_from_bank", "Assessments", "Import from Question Bank"),
    UIString("admin_assessments.no_questions_yet", "Assessments", "No questions yet — add one or import from a question bank."),
    UIString("admin_assessments.question_type_mcq", "Assessments", "Multiple choice"),
    UIString("admin_assessments.question_type_true_false", "Assessments", "True / False"),
    UIString("admin_assessments.question_type_short_answer", "Assessments", "Short answer"),
    UIString("admin_assessments.question_type_file_upload", "Assessments", "File upload (manually graded)"),
    UIString("admin_assessments.question_text_placeholder", "Assessments", "Question text"),
    UIString("admin_assessments.points_label", "Assessments", "Points"),
    UIString("admin_assessments.negative_marks_label", "Assessments", "Negative marks override (blank = assessment default)"),
    UIString("admin_assessments.add_option", "Assessments", "Add option"),
    UIString("admin_assessments.accepted_answer_placeholder", "Assessments", "Accepted answer"),
    UIString("admin_assessments.add_accepted_answer", "Assessments", "Add accepted answer"),
    UIString("admin_assessments.remove_question", "Assessments", "Remove question"),
    UIString("admin_assessments.import_bank_title", "Assessments", "Import Questions from Question Bank"),
    UIString("admin_assessments.import_bank_select_bank", "Assessments", "Question bank"),
    UIString("admin_assessments.import_bank_button", "Assessments", "Import selected"),
    UIString("admin_assessments.import_bank_none_selected", "Assessments", "Select at least one question to import."),
    UIString("admin_assessments.save_button", "Assessments", "Save changes"),
    UIString("admin_assessments.saving", "Assessments", "Saving…"),
    UIString("admin_assessments.create_button", "Assessments", "Create assessment"),
    UIString("admin_assessments.creating", "Assessments", "Creating…"),
    UIString("admin_assessments.create_error", "Assessments", "Couldn't create this assessment — check the questions and try again."),
    UIString("admin_assessments.update_error", "Assessments", "Couldn't save these changes — check the questions and try again."),
    UIString("admin_assessments.name_required_error", "Assessments", "Give the assessment a name first."),
    UIString("admin_assessments.saved_hint", "Assessments", "Saved. You can now assign this assessment to learners."),

    UIString("admin_assessments.tab_builder", "Assessments", "Builder"),
    UIString("admin_assessments.tab_assignments", "Assessments", "Assignments"),
    UIString("admin_assessments.tab_attempts", "Assessments", "Attempts & Submissions"),

    UIString("admin_assessments.assignments_heading", "Assessments", "Assign this assessment"),
    UIString("admin_assessments.new_assignment", "Assessments", "New assignment"),
    UIString("admin_assessments.publish_first_hint", "Assessments", "Publish this assessment before assigning it to learners."),
    UIString("admin_assessments.no_assignments_yet", "Assessments", "No assignments yet."),
    UIString("admin_assessments.target_type_label", "Assessments", "Assign to"),
    UIString("admin_assessments.target_all_users", "Assessments", "All Users"),
    UIString("admin_assessments.target_team", "Assessments", "Team"),
    UIString("admin_assessments.target_group", "Assessments", "Group"),
    UIString("admin_assessments.target_course", "Assessments", "Course"),
    UIString("admin_assessments.target_user", "Assessments", "Individual User"),
    UIString("admin_assessments.target_pick_placeholder", "Assessments", "Choose…"),
    UIString("admin_assessments.add_target", "Assessments", "Add target"),
    UIString("admin_assessments.remove_target", "Assessments", "Remove"),
    UIString("admin_assessments.start_at_label", "Assessments", "Opens at (blank = immediately)"),
    UIString("admin_assessments.due_at_label", "Assessments", "Due at (optional)"),
    UIString("admin_assessments.end_at_label", "Assessments", "Closes at (blank = never)"),
    UIString("admin_assessments.late_submission_label", "Assessments", "Allow late submission after the due date"),
    UIString("admin_assessments.max_attempts_override_label", "Assessments", "Override max attempts for this assignment (blank = use assessment default)"),
    UIString("admin_assessments.eligible_count_label", "Assessments", "{count} eligible users"),
    UIString("admin_assessments.assignment_status_draft", "Assessments", "Draft"),
    UIString("admin_assessments.assignment_status_published", "Assessments", "Published"),
    UIString("admin_assessments.availability_scheduled", "Assessments", "Scheduled"),
    UIString("admin_assessments.availability_active", "Assessments", "Active"),
    UIString("admin_assessments.availability_closed", "Assessments", "Closed"),
    UIString("admin_assessments.publish_assignment", "Assessments", "Publish"),
    UIString("admin_assessments.delete_assignment", "Assessments", "Delete"),
    UIString("admin_assessments.delete_assignment_confirm", "Assessments", "Delete this assignment? Any in-progress attempts under it are kept but become unreachable."),
    UIString("admin_assessments.save_assignment", "Assessments", "Save assignment"),
    UIString("admin_assessments.saving_assignment", "Assessments", "Saving…"),
    UIString("admin_assessments.assignment_error", "Assessments", "Couldn't save this assignment — check the targets and dates and try again."),
    UIString("admin_assessments.need_one_target_error", "Assessments", "Add at least one target first."),

    UIString("admin_assessments.attempts_heading", "Assessments", "Attempts & Submissions"),
    UIString("admin_assessments.select_assignment_label", "Assessments", "Assignment"),
    UIString("admin_assessments.no_assignment_selected", "Assessments", "Create an assignment first to see its attempts here."),
    UIString("admin_assessments.col_user", "Assessments", "Attempt"),
    UIString("admin_assessments.col_username", "Assessments", "Username"),
    UIString("admin_assessments.col_email", "Assessments", "Email"),
    UIString("admin_assessments.col_attempt_number", "Assessments", "#"),
    UIString("admin_assessments.col_status", "Assessments", "Status"),
    UIString("admin_assessments.col_score", "Assessments", "Score"),
    UIString("admin_assessments.col_started", "Assessments", "Started"),
    UIString("admin_assessments.col_submitted", "Assessments", "Submitted"),
    UIString("admin_assessments.attempt_status_in_progress", "Assessments", "In Progress"),
    UIString("admin_assessments.attempt_status_submitted", "Assessments", "Submitted"),
    UIString("admin_assessments.attempt_status_passed", "Assessments", "Passed"),
    UIString("admin_assessments.attempt_status_failed", "Assessments", "Failed"),
    UIString("admin_assessments.attempt_status_pending_evaluation", "Assessments", "Pending Evaluation"),
    UIString("admin_assessments.attempt_status_abandoned", "Assessments", "Abandoned"),
    UIString("admin_assessments.attempt_status_expired", "Assessments", "Expired"),
    UIString("admin_assessments.no_attempts_yet", "Assessments", "No attempts yet for this assignment."),
    UIString("admin_assessments.grade_button", "Assessments", "Grade"),
    UIString("admin_assessments.grade_pending_heading", "Assessments", "Needs manual grading"),
    UIString("admin_assessments.awarded_points_label", "Assessments", "Awarded points"),
    UIString("admin_assessments.mark_correct", "Assessments", "Mark correct"),
    UIString("admin_assessments.view_submitted_file", "Assessments", "Open"),
    UIString("admin_assessments.download_submitted_file", "Assessments", "Download"),
    UIString("admin_assessments.attempt_detail_heading", "Assessments", "Attempt details"),
    UIString("admin_assessments.mark_incorrect", "Assessments", "Mark incorrect"),
    UIString("admin_assessments.save_grades", "Assessments", "Save grades"),
    UIString("admin_assessments.saving_grades", "Assessments", "Saving…"),
    UIString("admin_assessments.grade_error", "Assessments", "Couldn't save these grades — try again."),
    UIString("admin_assessments.no_pending_answers", "Assessments", "Nothing left to grade on this attempt."),
    UIString("admin_assessments.view_attempt", "Assessments", "View"),
    UIString("admin_assessments.close", "Assessments", "Close"),

    # Phase 5 — Reports & Analytics tab (assessment detail page's 4th
    # tab, same per-assignment independent-reporting rule as Attempts &
    # Submissions). Computed client-side from the already-fetched
    # by-assignment attempts list — no new report endpoint needed.
    UIString("admin_assessments.tab_reports", "Assessments", "Reports & Analytics"),
    UIString("admin_assessments.report_tab_summary", "Assessments", "Summary"),
    UIString("admin_assessments.report_tab_participant", "Assessments", "Participant Report"),
    UIString("admin_assessments.report_tab_attempt", "Assessments", "Attempt Report"),
    UIString("admin_assessments.report_tab_question", "Assessments", "Question Analysis"),
    UIString("admin_assessments.summary_total_assigned", "Assessments", "Total Assigned"),
    UIString("admin_assessments.summary_not_started", "Assessments", "Not Started"),
    UIString("admin_assessments.summary_in_progress", "Assessments", "In Progress"),
    UIString("admin_assessments.summary_submitted", "Assessments", "Submitted"),
    UIString("admin_assessments.summary_passed", "Assessments", "Passed"),
    UIString("admin_assessments.summary_failed", "Assessments", "Failed"),
    UIString("admin_assessments.summary_abandoned", "Assessments", "Abandoned"),
    UIString("admin_assessments.summary_avg_score", "Assessments", "Average Score"),
    UIString("admin_assessments.summary_pass_pct", "Assessments", "Pass %"),
    UIString("admin_assessments.summary_completion_pct", "Assessments", "Completion %"),
    UIString("admin_assessments.export_csv", "Assessments", "Export CSV"),
    UIString("admin_assessments.col_participant", "Assessments", "Participant"),
    UIString("admin_assessments.col_total_questions", "Assessments", "Total Questions"),
    UIString("admin_assessments.col_attempted_questions", "Assessments", "Attempted"),
    UIString("admin_assessments.col_correct", "Assessments", "Correct"),
    UIString("admin_assessments.col_best_score", "Assessments", "Best Score"),
    UIString("admin_assessments.col_latest_status", "Assessments", "Latest Status"),
    UIString("admin_assessments.col_attempts_used", "Assessments", "Attempts Used"),
    UIString("admin_assessments.col_time_spent", "Assessments", "Time Spent"),
    UIString("admin_assessments.col_duration", "Assessments", "Duration"),
    UIString("admin_assessments.question_analysis_col_question", "Assessments", "Question"),
    UIString("admin_assessments.question_analysis_col_correct_pct", "Assessments", "Correct %"),
    UIString("admin_assessments.question_analysis_col_wrong_pct", "Assessments", "Wrong %"),
    UIString("admin_assessments.question_analysis_col_skip_pct", "Assessments", "Skipped %"),
    UIString("admin_assessments.question_analysis_col_progress", "Assessments", "Progress"),
    UIString("admin_assessments.no_attempts_for_report", "Assessments", "No attempts yet — nothing to report."),

    # Phase 5 — learner-facing "My Assessments" + course-embedded
    # Assessments tab + the attempt-taking flow itself
    # (app/[org]/(learner)/learn/assessments/*). Same interface both
    # places per the doc's own rule — see components/learner/
    # assessments-list.tsx.
    UIString("learner_assessments.page_description", "Learner Assessments", "Tests assigned to you — take them here, independent of any one course."),
    UIString("learner_assessments.tab_available", "Learner Assessments", "Available"),
    UIString("learner_assessments.tab_in_progress", "Learner Assessments", "In Progress"),
    UIString("learner_assessments.tab_completed", "Learner Assessments", "Completed"),
    UIString("learner_assessments.tab_expired", "Learner Assessments", "Expired"),
    UIString("learner_assessments.empty_available", "Learner Assessments", "Nothing to take right now."),
    UIString("learner_assessments.empty_in_progress", "Learner Assessments", "Nothing in progress."),
    UIString("learner_assessments.empty_completed", "Learner Assessments", "You haven't completed any assessments yet."),
    UIString("learner_assessments.empty_expired", "Learner Assessments", "Nothing expired."),
    UIString("learner_assessments.untimed", "Learner Assessments", "Untimed"),
    UIString("learner_assessments.start_button", "Learner Assessments", "Start"),
    UIString("learner_assessments.resume_button", "Learner Assessments", "Resume"),
    UIString("learner_assessments.view_result_button", "Learner Assessments", "View result"),
    UIString("learner_assessments.course_tab_heading", "Learner Assessments", "Assessments"),
    UIString("learner_assessments.course_tab_empty", "Learner Assessments", "No assessments assigned for this course yet."),
    UIString("learner_assessments.back_to_my_assessments", "Learner Assessments", "Back to My Assessments"),
    UIString("learner_assessments.loading", "Learner Assessments", "Loading…"),
    UIString("learner_assessments.not_eligible_heading", "Learner Assessments", "You can't take this assessment right now"),
    UIString("learner_assessments.instructions_heading", "Learner Assessments", "Instructions"),
    UIString("learner_assessments.instructions_default", "Learner Assessments", "Read each question carefully. Once you start, the timer (if any) begins immediately and can't be paused."),
    UIString("learner_assessments.start_attempt_button", "Learner Assessments", "Start attempt"),
    UIString("learner_assessments.starting", "Learner Assessments", "Starting…"),
    UIString("learner_assessments.time_remaining_label", "Learner Assessments", "Time remaining"),
    UIString("learner_assessments.question_nav_label", "Learner Assessments", "Question {current} of {total}"),
    UIString("learner_assessments.prev_question", "Learner Assessments", "Previous"),
    UIString("learner_assessments.next_question", "Learner Assessments", "Next"),
    UIString("learner_assessments.submit_button", "Learner Assessments", "Submit"),
    UIString("learner_assessments.submitting", "Learner Assessments", "Submitting…"),
    UIString("learner_assessments.submit_confirm", "Learner Assessments", "Submit your answers now? You can't change them after this."),
    UIString("learner_assessments.autosaving", "Learner Assessments", "Saving…"),
    UIString("learner_assessments.autosaved", "Learner Assessments", "Saved"),
    UIString("learner_assessments.result_heading", "Learner Assessments", "Result"),
    UIString("learner_assessments.result_passed", "Learner Assessments", "Passed"),
    UIString("learner_assessments.result_failed", "Learner Assessments", "Failed"),
    UIString("learner_assessments.result_pending", "Learner Assessments", "Awaiting manual review — your final result will show here once it's graded."),
    UIString("learner_assessments.result_abandoned", "Learner Assessments", "This attempt was abandoned (no activity for too long)."),
    UIString("learner_assessments.result_expired", "Learner Assessments", "This attempt's window closed before you submitted."),
    UIString("learner_assessments.your_score_label", "Learner Assessments", "Your score"),
    UIString("learner_assessments.correct_answer_label", "Learner Assessments", "Correct answer"),
    UIString("learner_assessments.file_upload_placeholder", "Learner Assessments", "Choose a file to upload as your answer"),
    UIString("learner_assessments.uploading", "Learner Assessments", "Uploading…"),
    UIString("learner_assessments.file_uploaded_label", "Learner Assessments", "Uploaded:"),
    UIString("learner_assessments.view_file_link", "Learner Assessments", "View file"),
    UIString("learner_assessments.upload_error", "Learner Assessments", "Couldn't upload that file — try again."),

    # Question Banks — app/[org]/(dashboard)/question-banks/page.tsx.
    UIString("qbank.new_bank_name_placeholder", "Question Banks", "New bank name"),
    UIString("qbank.description_placeholder", "Question Banks", "Description (optional)"),
    UIString("qbank.create", "Question Banks", "Create"),
    UIString("qbank.enter_name_first", "Question Banks", "Enter a bank name first."),
    UIString("qbank.create_error", "Question Banks", "Couldn't create that question bank — try again."),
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
    UIString("users_admin.bulk_csv_uploading_title", "Users & Access", "Uploading and creating accounts…"),
    UIString("users_admin.bulk_csv_uploading_hint", "Users & Access", "This can take a moment for a large file — don't close this tab."),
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
    UIString("users_admin.qr_tab_join", "Users & Access", "Join"),
    UIString("users_admin.qr_tab_install", "Users & Access", "Install app"),
    UIString("users_admin.qr_install_heading", "Users & Access", "Scan to install"),
    UIString(
        "users_admin.join_qr_hint", "Users & Access",
        "Opens the sign-up form with this organisation already filled in",
    ),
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
    # All Users is now a plain, searchable roster (see
    # components/shell/users/users-directory-table.tsx) — these two are
    # new for that search box, the rest of this table's strings below
    # are unchanged and shared with User Access Management's own
    # (editable) copy of the same table.
    UIString("users_admin.search_users_placeholder", "Users & Access", "Search by name or email"),
    UIString("users_admin.no_users_match_search", "Users & Access", "No users match your search."),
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
    UIString("recognition.badge_create_error", "Recognition", "Couldn't create that badge — try again."),
    UIString("recognition.badge_update_error", "Recognition", "Couldn't save that badge — try again."),
    UIString("recognition.badge_delete_error", "Recognition", "Couldn't delete that badge — try again."),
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
    UIString("recognition.referral_tab", "Recognition", "Referral"),
    UIString("recognition.referral_points_label", "Recognition", "Points per referral"),
    UIString(
        "recognition.referral_points_hint", "Recognition",
        "Awarded to the referring learner once an Org Admin approves the person they referred. Set to 0 to turn off the reward — referrals are still counted either way.",
    ),
    UIString("recognition.referral_save", "Recognition", "Save"),
    UIString("recognition.referral_saved", "Recognition", "Saved"),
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

    # All Reports — app/[org]/(dashboard)/reports/all/page.tsx, the new
    # 5-report-type switcher (Combine Reports reuses reports.* above
    # unchanged; the other 4 types get their own sections below).
    UIString("all_reports.page_description", "All Reports", "Pick a report type below. Each one exports to CSV."),
    UIString("all_reports.export_button", "All Reports", "Export report"),
    UIString("all_reports.type_combine", "All Reports", "Combine Reports"),
    UIString("all_reports.type_course_progress", "All Reports", "Course Progress"),
    UIString("all_reports.type_certificates_given", "All Reports", "Certificates Given"),
    UIString("all_reports.type_resources_used", "All Reports", "Resources Used"),
    UIString("all_reports.type_skill_gaps", "All Reports", "Skill Gaps"),
    UIString("all_reports.course_filter_label", "All Reports", "Course"),
    UIString("all_reports.course_filter_placeholder", "All Reports", "Select a course…"),
    UIString("all_reports.all_courses_option", "All Reports", "All courses"),
    UIString("all_reports.team_filter_label", "All Reports", "Team"),
    UIString("all_reports.all_teams_option", "All Reports", "All teams"),
    UIString("all_reports.group_filter_label", "All Reports", "Group"),
    UIString("all_reports.all_groups_option", "All Reports", "All groups"),
    UIString("all_reports.user_filter_label", "All Reports", "Learner"),
    UIString("all_reports.all_users_option", "All Reports", "All learners"),
    UIString("all_reports.loading", "All Reports", "Loading…"),
    UIString("all_reports.select_course_prompt", "All Reports", "Select a course above to see its report."),

    UIString("course_progress.col_learner", "Course Progress report", "Learner"),
    UIString("course_progress.col_status", "Course Progress report", "Status"),
    UIString("course_progress.status_not_started", "Course Progress report", "Not started"),
    UIString("course_progress.status_in_progress", "Course Progress report", "In progress"),
    UIString("course_progress.status_completed", "Course Progress report", "Completed"),
    UIString("course_progress.col_avg_score", "Course Progress report", "Avg score"),
    UIString("course_progress.no_rows", "Course Progress report", "No learners enrolled on this course yet."),

    UIString("certificates_given.col_learner", "Certificates Given report", "Learner"),
    UIString("certificates_given.col_course", "Certificates Given report", "Course"),
    UIString("certificates_given.col_issued_at", "Certificates Given report", "Issued"),
    UIString("certificates_given.col_code", "Certificates Given report", "Certificate code"),
    UIString("certificates_given.no_rows", "Certificates Given report", "No certificates issued yet."),

    UIString("resources_used.col_resource", "Resources Used report", "Resource"),
    UIString("resources_used.col_course", "Resources Used report", "Course"),
    UIString("resources_used.col_enrolled", "Resources Used report", "Enrolled"),
    UIString("resources_used.col_downloaded", "Resources Used report", "Downloaded"),
    UIString("resources_used.col_download_pct", "Resources Used report", "Download %"),
    UIString("resources_used.col_last_downloaded", "Resources Used report", "Last downloaded"),
    UIString("resources_used.no_rows", "Resources Used report", "No WATCH/READ/SCORM resources to report on yet."),

    UIString("skill_achievement.col_learner", "Skill Gaps report", "Learner"),
    UIString("skill_achievement.col_course", "Skill Gaps report", "Course"),
    UIString("skill_achievement.col_skills_achieved", "Skill Gaps report", "Skills achieved"),
    UIString("skill_achievement.no_skills_yet", "Skill Gaps report", "None yet"),
    UIString("skill_achievement.no_rows", "Skill Gaps report", "No skill-tagged courses to report on yet."),

    # Teams page
    UIString("teams.new_team_placeholder", "Teams", "New team name"),
    UIString("teams.add_team", "Teams", "Add team"),
    UIString("teams.adding", "Teams", "Adding…"),
    UIString("teams.enter_name_error", "Teams", "Enter a team name first."),
    UIString("teams.loading", "Teams", "Loading teams…"),
    UIString("teams.load_error", "Teams", "Couldn't load teams — is the backend running?"),
    UIString("teams.no_teams", "Teams", "No teams yet — add your first one above."),
    UIString("teams.member_count_suffix", "Teams", "{count} members"),
    UIString("teams.members_label", "Teams", "Members"),
    UIString("teams.delete_confirm", "Teams", 'Delete "{name}"? Members are unassigned, not deleted.'),
    UIString("teams.loading_members", "Teams", "Loading members…"),
    UIString("teams.no_members", "Teams", "No members yet."),
    UIString("teams.members_selected", "Teams", "{count} selected"),
    UIString("teams.remove_selected", "Teams", "Remove {count} selected"),
    UIString("teams.removing", "Teams", "Removing…"),
    UIString("teams.add_to_team", "Teams", "Add to this team"),
    UIString("teams.add_selected", "Teams", "Add {count} selected"),
    UIString("teams.remove_from_team_tooltip", "Teams", "Remove from team"),
    UIString("teams.description_placeholder", "Teams", "Description (optional)"),
    UIString("teams.saving", "Teams", "Saving…"),
    UIString("teams.save", "Teams", "Save"),
    UIString("teams.cancel", "Teams", "Cancel"),
    UIString("teams.rename_error", "Teams", "Couldn't save that team — try again."),
    UIString("teams.delete_error", "Teams", "Couldn't delete that team — try again."),

    # Categories page
    UIString("categories.page_title", "Categories", "Course Categories"),
    UIString("categories.manage_heading", "Categories", "Manage categories"),
    UIString(
        "categories.page_description", "Categories",
        "Tag and group your courses, with up to 4 levels of sub-categories.",
    ),
    UIString("categories.name_placeholder", "Categories", "Category name"),
    UIString("categories.description_placeholder", "Categories", "Description (optional)"),
    UIString("categories.parent_top_level_option", "Categories", "No parent — top-level"),
    UIString("categories.parent_label", "Categories", "Parent category"),
    UIString("categories.add_button", "Categories", "Add"),
    UIString("categories.adding", "Categories", "Adding…"),
    UIString("categories.saving", "Categories", "Saving…"),
    UIString("categories.save", "Categories", "Save"),
    UIString("categories.cancel", "Categories", "Cancel"),
    UIString("categories.enter_name_error", "Categories", "Enter a category name first."),
    UIString("categories.create_error", "Categories", "Couldn't create that category — try again."),
    UIString("categories.rename_error", "Categories", "Couldn't save that category — try again."),
    UIString("categories.delete_error", "Categories", "Couldn't delete that category — try again."),
    UIString("categories.loading", "Categories", "Loading categories…"),
    UIString("categories.no_categories", "Categories", "No categories yet — add your first one above."),
    UIString("categories.course_count_suffix", "Categories", "{count} courses"),
    UIString(
        "categories.delete_confirm", "Categories",
        'Delete "{name}"? Its courses become Uncategorized and its sub-categories move to top-level.',
    ),
    UIString("categories.edit_tooltip", "Categories", "Edit"),
    UIString("categories.delete_tooltip", "Categories", "Delete"),

    # Live Classes page content (settings.live_classes_heading etc. in
    # "Org Settings" are the separate video-provider-credentials card —
    # this is the actual schedule/list page learners and admins both see).
    UIString("live_classes.description", "Live Classes", "Schedule a live video session over BigBlueButton or Zoom. It shows up on the Calendar page for everyone it's sent to — all users in the org, one course's learners, or a hand-picked list."),
    UIString("live_classes.status_scheduled", "Live Classes", "Scheduled"),
    UIString("live_classes.status_live", "Live Classes", "Live now"),
    UIString("live_classes.status_ended", "Live Classes", "Ended"),
    UIString("live_classes.target_all", "Live Classes", "All users"),
    UIString("live_classes.target_team", "Live Classes", "Team: {team}"),
    UIString("live_classes.target_team_generic", "Live Classes", "A team's users"),
    UIString("live_classes.target_course", "Live Classes", "Course: {course}"),
    UIString("live_classes.target_course_generic", "Live Classes", "A course's users"),
    UIString("live_classes.target_handpicked", "Live Classes", "{count} hand-picked user(s)"),
    UIString("live_classes.scheduled_by", "Live Classes", "Scheduled by {name}"),
    UIString("live_classes.start_join", "Live Classes", "Start / Join"),
    UIString("live_classes.view_recording", "Live Classes", "View recording"),
    UIString("live_classes.notify_whatsapp_tooltip", "Live Classes", "Notify via WhatsApp"),
    UIString("live_classes.edit_tooltip", "Live Classes", "Edit"),
    UIString("live_classes.delete_tooltip", "Live Classes", "Delete"),
    UIString("live_classes.delete_confirm", "Live Classes", 'Delete "{title}"? Students will no longer be able to join.'),
    UIString("live_classes.join_error", "Live Classes", "Couldn't get a join link."),
    UIString("live_classes.schedule_button", "Live Classes", "Schedule a live class"),
    UIString("live_classes.dialog_edit_title", "Live Classes", "Edit live class"),
    UIString("live_classes.dialog_create_title", "Live Classes", "Schedule a live class"),
    UIString("live_classes.notify_heading", "Live Classes", 'Notify about "{title}"'),
    UIString("live_classes.notify_helper", "Live Classes", "Tells recipients this session is scheduled, with its date/time and a link to the Calendar page to join."),
    UIString("live_classes.notify_course_option", "Live Classes", "This session's course: {course}"),
    UIString("live_classes.notify_handpicked_option", "Live Classes", "This session's hand-picked list ({count} users)"),

    # Notifications page — tab CONTENT (distinct from the "Notifications
    # tabs" section above, which is just the 6 tab labels themselves).
    UIString("notifications.smtp_default_notice", "Notifications", "By default, reminder and invite emails send from Riosmart's shared mail servers. Turn this on to send from your own domain instead — better deliverability and your org's own \"From\" address."),
    UIString("notifications.smtp_use_own_label", "Notifications", "Use our own SMTP server"),
    UIString("notifications.smtp_use_own_desc", "Notifications", "Send via your organization's mail server instead of Riosmart's default"),
    UIString("notifications.smtp_host_label", "Notifications", "SMTP host"),
    UIString("notifications.smtp_port_label", "Notifications", "Port"),
    UIString("notifications.smtp_encryption_label", "Notifications", "Encryption"),
    UIString("notifications.smtp_username_label", "Notifications", "Username"),
    UIString("notifications.smtp_password_label", "Notifications", "Password"),
    UIString("notifications.smtp_from_name_label", "Notifications", "From name"),
    UIString("notifications.smtp_from_email_label", "Notifications", "From email"),
    UIString("notifications.smtp_save_button", "Notifications", "Save settings"),
    UIString("notifications.smtp_send_test_button", "Notifications", "Send test email"),
    UIString("notifications.smtp_sending", "Notifications", "Sending…"),
    UIString("notifications.smtp_save_error", "Notifications", "Couldn't save."),
    UIString("notifications.smtp_fallback_label", "Notifications", "Use Riosmart's shared mail server"),
    UIString("notifications.smtp_fallback_approved", "Notifications", "Approved — your reminder and invite emails now send through Riosmart's platform SMTP."),
    UIString("notifications.smtp_fallback_requested", "Notifications", "Requested — waiting for a Super Admin to approve this."),
    UIString("notifications.smtp_fallback_denied", "Notifications", "Your request was declined. You can ask again, or set up your own SMTP above."),
    UIString("notifications.smtp_fallback_none", "Notifications", "Don't have your own mail server? Ask to send through Riosmart's instead — a Super Admin has to approve it first."),
    UIString("notifications.smtp_fallback_pending_badge", "Notifications", "Pending"),
    UIString("notifications.smtp_fallback_active_badge", "Notifications", "Active"),
    UIString("notifications.smtp_fallback_request_button", "Notifications", "Request access"),
    UIString("notifications.smtp_fallback_request_again_button", "Notifications", "Request again"),
    UIString("notifications.smtp_fallback_requesting", "Notifications", "Requesting…"),
    UIString("notifications.smtp_saved", "Notifications", "Saved"),
    UIString("notifications.smtp_save_only_button", "Notifications", "Save without testing"),
    UIString("notifications.smtp_section_mail_server", "Notifications", "Mail server"),
    UIString("notifications.smtp_section_sender", "Notifications", "Sender & sending"),
    UIString("notifications.smtp_rate_limit_label", "Notifications", "Most emails per hour"),
    UIString("notifications.smtp_rate_limit_help", "Notifications", "0 = no limit. Large mailings wait their turn; sign-in codes and password resets always go at once."),
    UIString("notifications.smtp_test_to_label", "Notifications", "Send a test email to"),
    UIString("notifications.smtp_test_to_placeholder", "Notifications", "Leave blank to send to yourself"),
    UIString("notifications.subtab_sending", "Notifications", "Sending"),
    UIString("notifications.subtab_reminders", "Notifications", "Automatic reminders"),
    UIString("notifications.subtab_status", "Notifications", "Is it running?"),
    UIString("notifications.status_not_configured", "Notifications", "No mail server set up yet"),
    UIString("notifications.status_connected", "Notifications", "Connected"),
    UIString("notifications.status_failed", "Notifications", "Couldn't connect"),
    UIString("notifications.status_last_sent", "Notifications", "Last email sent"),
    UIString("notifications.status_never", "Notifications", "Never"),
    UIString("notifications.status_sent_last_hour", "Notifications", "Sent in the last hour"),
    UIString("notifications.status_last_error", "Notifications", "Last error"),
    UIString("notifications.status_recheck", "Notifications", "Check again"),
    UIString("notifications.status_checking", "Notifications", "Checking…"),
    UIString("notifications.templates_desc", "Notifications", "These templates are used automatically by the reminder rules below. Variables like {{learner_name}} are filled in per recipient when the email sends."),
    UIString("notifications.template_cat_account", "Notifications", "Accounts"),
    UIString("notifications.template_cat_course", "Notifications", "Courses"),
    UIString("notifications.template_cat_certificate", "Notifications", "Certificates"),
    UIString("notifications.template_category_label", "Notifications", "Category"),
    UIString("notifications.template_category_empty", "Notifications", "No templates in this category yet."),
    UIString("notifications.template_subject_label", "Notifications", "Subject"),
    UIString("notifications.template_greeting_label", "Notifications", "Greeting"),
    UIString("notifications.template_body_label", "Notifications", "Text"),
    UIString("notifications.template_button_label", "Notifications", "Button"),
    UIString("notifications.template_button_placeholder", "Notifications", "Leave blank for no button"),
    UIString("notifications.template_button_url_label", "Notifications", "Button link"),
    UIString("notifications.template_button_url_placeholder", "Notifications", "https://…"),
    UIString("notifications.template_button_url_hint", "Notifications", "Where the button goes. Leave blank and the button won't be clickable."),
    UIString("notifications.template_below_button_label", "Notifications", "Text below the button (optional)"),
    UIString("notifications.template_below_button_placeholder", "Notifications", "e.g. This link works for {{days}} days."),
    UIString("notifications.template_look_label", "Notifications", "Look"),
    UIString("notifications.template_look_same_option", "Notifications", "Same as your other emails"),
    UIString("notifications.template_merge_fields_label", "Notifications", "Details you can use"),
    UIString("notifications.template_merge_fields_hint", "Notifications", "A line is left out when its detail is missing, such as a due date the course doesn't have."),
    UIString("notifications.template_preview_label", "Notifications", "How this will look"),
    UIString("notifications.template_preview_loading", "Notifications", "Preview loading…"),
    UIString("notifications.template_preview_sample_hint", "Notifications", "Shown with made-up example details."),
    UIString("notifications.template_save_button", "Notifications", "Save template"),
    UIString("notifications.template_add_button", "Notifications", "Add template"),
    UIString("notifications.template_system_badge", "Notifications", "System"),
    UIString("notifications.template_original_badge", "Notifications", "Original"),
    UIString("notifications.template_yours_badge", "Notifications", "Yours"),
    UIString("notifications.template_delete_confirm", "Notifications", 'Delete "{name}" template?'),
    UIString("notifications.rules_desc", "Notifications", "Control when reminders fire and where they're delivered — email, in-app, or both. Before/on/after-due-date rules apply org-wide to every course with a due date. On a specific date, weekly, and monthly rules run on their own schedule and go either to every user in the org or to one course's enrolled learners, whichever you pick below."),
    UIString("notifications.subtab_templates", "Notifications", "Templates"),
    UIString("notifications.subtab_look", "Notifications", "Look"),
    UIString("notifications.look_desc", "Notifications", "Choose how your outgoing emails are laid out, and an optional closing line (such as a copyright notice) that appears on every one."),
    UIString("notifications.look_card", "Notifications", "Card"),
    UIString("notifications.look_card_desc", "Notifications", "White card on a tinted page"),
    UIString("notifications.look_banner", "Notifications", "Banner"),
    UIString("notifications.look_banner_desc", "Notifications", "Your colour and logo across the top"),
    UIString("notifications.look_line", "Notifications", "Line"),
    UIString("notifications.look_line_desc", "Notifications", "Quiet page with one thin line of colour"),
    UIString("notifications.look_letter", "Notifications", "Letter"),
    UIString("notifications.look_letter_desc", "Notifications", "Plain, like a personal email"),
    UIString("notifications.look_branding_hint", "Notifications", "Uses your logo and colour from Branding"),
    UIString("notifications.look_closing_lines_label", "Notifications", "Closing lines (optional)"),
    UIString("notifications.look_closing_lines_placeholder", "Notifications", "e.g. © 2026 Your Company. All rights reserved."),
    UIString("notifications.look_closing_lines_hint", "Notifications", "Shown at the bottom of every email this org sends."),
    UIString("notifications.look_save_button", "Notifications", "Save look"),
    UIString("notifications.look_save_error", "Notifications", "Couldn't save."),
    UIString("notifications.log_desc_email", "Notifications", "Every email this org has tried to send — who it went to, what it was, which SMTP it went through, and whether it actually sent."),
    UIString("notifications.log_summary", "Notifications", "{sent} sent, {failed} failed, {skipped} waiting"),
    UIString("notifications.log_search_placeholder", "Notifications", "Name, email, or subject"),
    UIString("notifications.log_search_placeholder_whatsapp", "Notifications", "Phone number"),
    UIString("notifications.log_status_label", "Notifications", "Status"),
    UIString("notifications.log_status_all", "Notifications", "All"),
    UIString("notifications.log_col_to", "Notifications", "To"),
    UIString("notifications.log_col_email", "Notifications", "Email"),
    UIString("notifications.log_col_subject", "Notifications", "Subject"),
    UIString("notifications.log_col_via", "Notifications", "Via"),
    UIString("notifications.log_col_status", "Notifications", "Status"),
    UIString("notifications.log_col_when", "Notifications", "When"),
    UIString("notifications.log_col_kind", "Notifications", "Kind"),
    UIString("notifications.log_status_sent", "Notifications", "Sent"),
    UIString("notifications.log_status_failed", "Notifications", "Failed"),
    UIString("notifications.log_status_not_sent", "Notifications", "Not sent"),
    UIString("notifications.log_none_yet_email", "Notifications", "No emails sent yet."),
    UIString("notifications.log_export_error", "Notifications", "Couldn't export."),
    UIString("notifications.log_delete_error", "Notifications", "Couldn't delete."),
    UIString("notifications.log_source_org", "Notifications", "Your SMTP"),
    UIString("notifications.log_source_platform", "Notifications", "Riosmart shared SMTP"),
    UIString("notifications.whatsapp_desc", "Notifications", "Send WhatsApp notifications through your own SendZen account — when a learner earns a certificate (automatic), and whenever you choose to notify a team or a course's enrolled users about a course launch or a live session (from that course's or session's own page)."),
    UIString("notifications.whatsapp_enable_label", "Notifications", "Enable WhatsApp notifications"),
    UIString("notifications.whatsapp_enable_desc", "Notifications", "Turn off to stop every WhatsApp send for this org, without losing your settings"),
    UIString("notifications.whatsapp_credentials_heading", "Notifications", "SendZen credentials"),
    UIString("notifications.whatsapp_save_test_heading", "Notifications", "Save & test"),
    UIString("notifications.whatsapp_api_key_label", "Notifications", "API key"),
    UIString("notifications.whatsapp_number_label", "Notifications", "WhatsApp Business number (with country code, no +)"),
    UIString("notifications.whatsapp_save_button", "Notifications", "Save settings"),
    UIString("notifications.whatsapp_send_test_button", "Notifications", "Send test message to my number"),
    UIString("notifications.whatsapp_sending", "Notifications", "Sending…"),
    UIString("notifications.whatsapp_templates_heading", "Notifications", "Message templates"),
    UIString("notifications.whatsapp_templates_desc", "Notifications", "Each row is one of your Meta-approved WhatsApp templates (created and approved in your SendZen dashboard — this app can't edit a template's own wording, only pick which approved template to use for each trigger)."),
    UIString("notifications.whatsapp_template_name_suffix", "Notifications", "{kind} — template name"),
    UIString("notifications.whatsapp_language_label", "Notifications", "Language"),
    UIString("notifications.whatsapp_save_template_button", "Notifications", "Save"),
    UIString("notifications.log_desc_whatsapp", "Notifications", "Every WhatsApp message this org has tried to send — who it went to, what it was, and whether it actually sent."),
    UIString("notifications.log_none_yet_whatsapp", "Notifications", "No WhatsApp messages sent yet."),

    # Org Settings' General page — plan/seats banner, logo flow, profile form
    UIString("settings.plan_label", "Org Settings", "Plan"),
    UIString("settings.seats_used_label", "Org Settings", "Seats used"),
    UIString("settings.seats_of", "Org Settings", "of {limit}"),
    UIString("settings.need_more_seats", "Org Settings", "Need more seats? Contact Riosmart to raise your limit."),
    UIString("settings.upload_logo", "Org Settings", "Upload logo"),
    UIString("settings.replace_logo", "Org Settings", "Replace logo"),
    UIString("settings.uploading_logo", "Org Settings", "Uploading…"),
    UIString("settings.remove_logo", "Org Settings", "Remove"),
    UIString("settings.logo_hint", "Org Settings", "PNG or SVG, shown on the learner login and reports"),
    UIString("settings.org_name_label", "Org Settings", "Organization name"),
    UIString("settings.url_slug_label", "Org Settings", "URL slug"),
    UIString("settings.industry_label", "Org Settings", "Industry"),
    UIString("settings.timezone_label", "Org Settings", "Timezone"),
    UIString("settings.contact_email_label", "Org Settings", "Billing/contact email"),
    UIString("settings.custom_username_label", "Org Settings", "Allow custom usernames"),
    UIString("settings.custom_username_desc", "Org Settings", "By default every user logs in with their email. Turn this on to let users set their own username from their profile — they can still log in with their email either way."),
    UIString("settings.save_changes_button", "Org Settings", "Save changes"),

    # Billing details card (settings.billing_details is the heading, already registered above)
    UIString("settings.billing_desc", "Org Settings", 'Shown as "Billed to" on your subscription and course-enrolment invoices. GSTIN is optional — leave it blank if your organization isn\'t GST-registered.'),
    UIString("settings.billing_location_label", "Org Settings", "Location"),
    UIString("settings.billing_location_placeholder", "Org Settings", "Office address for invoices"),
    UIString("settings.billing_city_label", "Org Settings", "City"),
    UIString("settings.billing_pincode_label", "Org Settings", "Pincode"),
    UIString("settings.billing_country_label", "Org Settings", "Country"),
    UIString("settings.billing_gstin_label", "Org Settings", "GSTIN (optional)"),
    UIString("settings.billing_state_label", "Org Settings", "State"),
    UIString("settings.billing_tax_note", "Org Settings", "Your subscription invoice shows CGST+SGST when your state matches Riosmart's own registered state, and IGST otherwise."),
    UIString("settings.save_button", "Org Settings", "Save"),
    UIString("settings.save_error_generic", "Org Settings", "Couldn't save."),

    # Razorpay gateway card (settings.razorpay_gateway is the heading, already registered above)
    UIString("settings.razorpay_desc", "Org Settings", "Your own Razorpay account — paid course enrolment money goes straight here, not to Riosmart. Required before you can turn on paid enrolment for any course."),
    UIString("settings.razorpay_key_id_label", "Org Settings", "Key ID"),
    UIString("settings.razorpay_key_secret_label", "Org Settings", "Key secret"),
    UIString("settings.razorpay_webhook_secret_label", "Org Settings", "Webhook secret"),
    UIString("settings.razorpay_already_set_suffix", "Org Settings", "(already set — leave blank to keep it)"),
    UIString("settings.razorpay_webhook_url_note", "Org Settings", 'Webhook URL — add this in your Razorpay dashboard, subscribed to "payment.captured"'),

    # Live Classes credentials card (settings.live_classes_heading/bigbluebutton_heading/zoom_heading are already registered above)
    UIString("settings.live_classes_desc", "Org Settings", "Your own video provider credentials — live classes you schedule run on your own BigBlueButton server or Zoom account, not a shared one. A provider only shows up when scheduling a class once its own fields below are filled in."),
    UIString("settings.live_classes_server_url_label", "Org Settings", "Server URL"),
    UIString("settings.live_classes_shared_secret_label", "Org Settings", "Shared secret"),
    UIString("settings.live_classes_account_id_label", "Org Settings", "Account ID"),
    UIString("settings.live_classes_client_id_label", "Org Settings", "Client ID"),
    UIString("settings.live_classes_client_secret_label", "Org Settings", "Client secret"),
    UIString("settings.live_classes_provider_note", "Org Settings", "A provider stays unavailable to schedule until all of its own fields above are set."),

    # Language Customisation card's own explanation text + editor chrome
    # (settings.language_customisation is the heading, already registered above)
    UIString("settings.lang_custom_desc_1", "Org Settings", "Rename main nav labels, page headings, buttons and section labels for your org — per language. Leave a field blank to fall back to the default English text. This is separate from the {mlang} tags used in course/quiz content, which every viewer resolves the same way regardless of this setting."),
    UIString("settings.lang_custom_desc_2", "Org Settings", 'The Language dropdown below only picks which language you\'re editing — saving here doesn\'t change what you personally see. What each person sees is decided by their own Preferred language (set on their Profile page), independently of anyone else\'s. Use the "Preview in my account" button to switch your own Preferred language to whichever one you\'re editing, so you can see your changes take effect right away.'),
    UIString("settings.lang_custom_language_label", "Org Settings", "Language"),
    UIString("settings.lang_custom_current_language", "Org Settings", "This is your current language"),
    UIString("settings.lang_custom_preview_button", "Org Settings", "Preview in my account (switch mine to {lang})"),
    UIString("settings.lang_custom_switching", "Org Settings", "Switching…"),
    UIString("settings.lang_custom_search_label", "Org Settings", "Search strings"),
    UIString("settings.lang_custom_search_placeholder", "Org Settings", 'e.g. "Courses", or a section name…'),
    UIString("settings.lang_custom_only_customised", "Org Settings", "Only customised"),
    UIString("settings.lang_custom_count_of_total", "Org Settings", "{count} of {total} customised"),
    UIString("settings.lang_custom_no_match", "Org Settings", 'No strings match "{search}".'),
    UIString("settings.lang_custom_section_customised_badge", "Org Settings", "{count} customised"),
    UIString("settings.lang_custom_reset_tooltip", "Org Settings", "Reset to default"),
    UIString("settings.lang_custom_saved", "Org Settings", "Saved."),

    # Audit Log page — search/filter bar, table, pagination, export, bulk delete
    UIString("audit_log.search_label", "Audit Log", "Search"),
    UIString("audit_log.search_placeholder", "Audit Log", "Name, email, code or course"),
    UIString("audit_log.cancel", "Audit Log", "Cancel"),
    UIString("audit_log.what_label", "Audit Log", "What"),
    UIString("audit_log.what_all", "Audit Log", "Everything"),
    UIString("audit_log.what_course", "Audit Log", "Courses"),
    UIString("audit_log.what_module", "Audit Log", "Modules"),
    UIString("audit_log.what_user", "Audit Log", "Users"),
    UIString("audit_log.what_role", "Audit Log", "Roles"),
    UIString("audit_log.from_label", "Audit Log", "From"),
    UIString("audit_log.to_label", "Audit Log", "To"),
    UIString("audit_log.search_button", "Audit Log", "Search"),
    UIString("audit_log.export_button", "Audit Log", "Download Excel"),
    UIString("audit_log.exporting", "Audit Log", "Exporting…"),
    UIString("audit_log.export_error", "Audit Log", "Couldn't export right now."),
    UIString("audit_log.delete_selected", "Audit Log", "Delete selected ({count})"),
    UIString("audit_log.deleting", "Audit Log", "Deleting…"),
    UIString("audit_log.delete_confirm", "Audit Log", "Permanently delete {count} audit log entries? This can't be undone."),
    UIString("audit_log.delete_error", "Audit Log", "Couldn't delete the selected entries."),
    UIString("audit_log.col_when", "Audit Log", "When"),
    UIString("audit_log.col_who", "Audit Log", "Who"),
    UIString("audit_log.col_what", "Audit Log", "What"),
    UIString("audit_log.col_about", "Audit Log", "About"),
    UIString("audit_log.loading", "Audit Log", "Loading…"),
    UIString("audit_log.empty", "Audit Log", "Nothing logged yet."),
    UIString("audit_log.no_match", "Audit Log", "No entries match these filters."),
    UIString("audit_log.page_size_label", "Audit Log", "Rows per page"),
    UIString("audit_log.pagination_summary", "Audit Log", "{from}–{to} of {total}"),
    UIString("audit_log.page_label", "Audit Log", "Page {page} of {pages}"),
    UIString("audit_log.prev_page", "Audit Log", "Previous"),
    UIString("audit_log.next_page", "Audit Log", "Next"),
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
