/**
 * Registry of UI strings an org admin can rename per language (Moodle's
 * "Language customisation") — kept in sync with
 * backend/app/core/ui_strings.py (same deliberate duplication as
 * countries.ts/languages.ts). Main nav labels / page headings / buttons /
 * section labels ONLY, never minor copy — see that file's docstring.
 */
export interface UIStringDef {
  key: string;
  section: string;
  default: string;
}

export const UI_STRINGS: UIStringDef[] = [
  // Org Admin / Team Lead / custom-role sidebar (components/shell/sidebar.tsx)
  { key: "nav.dashboard", section: "Navigation", default: "Dashboard" },
  { key: "nav.my_team", section: "Navigation", default: "My Team" },
  { key: "nav.teams", section: "Navigation", default: "Teams" },
  { key: "nav.courses", section: "Navigation", default: "Courses" },
  { key: "nav.question_banks", section: "Navigation", default: "Question Banks" },
  { key: "nav.users", section: "Navigation", default: "Users & Access" },
  { key: "nav.recognition", section: "Navigation", default: "Recognition" },
  { key: "nav.reports", section: "Navigation", default: "Reports" },
  { key: "nav.notifications", section: "Navigation", default: "Notifications" },
  { key: "nav.live_classes", section: "Navigation", default: "Live Classes" },
  { key: "nav.audit_log", section: "Navigation", default: "Audit Log" },
  { key: "nav.roles", section: "Navigation", default: "Roles" },
  { key: "nav.billing", section: "Navigation", default: "Billing" },
  { key: "nav.support", section: "Navigation", default: "Support" },
  { key: "nav.landing_page", section: "Navigation", default: "Landing Page" },
  { key: "nav.org_settings", section: "Navigation", default: "Org Settings" },
  // Learner's own nav (components/learner/learner-nav.tsx)
  { key: "learner_nav.home", section: "Learner navigation", default: "Home" },
  { key: "learner_nav.my_courses", section: "Learner navigation", default: "My Courses" },
  { key: "learner_nav.calendar", section: "Learner navigation", default: "Calendar" },
  { key: "learner_nav.progress", section: "Learner navigation", default: "Progress" },
  { key: "learner_nav.payments", section: "Learner navigation", default: "Payments" },
  { key: "learner_nav.profile", section: "Learner navigation", default: "Profile" },
  // Page headings with no identical nav label to reuse
  { key: "page.org_dashboard", section: "Page headings", default: "Organization dashboard" },
  { key: "page.reports_analytics", section: "Page headings", default: "Reports & Analytics" },
  // The explanatory paragraph directly under a page's own heading (only
  // the handful of pages that actually have one fixed subtitle — not
  // every page has this).
  {
    key: "page.reports_description", section: "Page descriptions",
    default: "How the org is actually doing — completion, grades and certificates, computed live from course and quiz "
      + "data. A Team Lead sees every team they manage here (by default every team in the org).",
  },
  {
    key: "page.audit_log_description", section: "Page descriptions",
    default: "Who changed a course, graded an attempt, or edited a user's role — every admin-meaningful write in this "
      + "org, newest first. Written automatically; nothing here can be edited or deleted.",
  },
  {
    key: "page.question_banks_description", section: "Page descriptions",
    default: "Reusable pools of quiz questions — build once, import into any quiz module across any course.",
  },
  {
    key: "page.billing_description", section: "Page descriptions",
    default: "Your organization's subscription payments to Riosmart — every checkout attempt, newest first. A GST "
      + "invoice is emailed automatically as soon as a payment is confirmed, and you can re-download any of them "
      + "here any time.",
  },
  {
    key: "page.roles_description", section: "Page descriptions",
    default: "Define custom roles with exactly the capabilities they need. Super Admin and Org Admin always have "
      + "every capability and can't be changed; Team Lead and Learner's own capabilities can be customized below.",
  },
  // Learner course view — tabs and buttons
  { key: "learn.tab_modules", section: "Course view", default: "Modules" },
  { key: "learn.tab_quiz", section: "Course view", default: "Quiz" },
  { key: "learn.submit_quiz_button", section: "Course view", default: "Submit quiz" },
  { key: "learn.mark_complete_button", section: "Course view", default: "Mark complete" },
  // Org Admin's own course-management page's stat tiles and
  // Settings-tab section headers.
  { key: "course.stat_modules", section: "Course management", default: "Modules" },
  { key: "course.stat_enrolled_learners", section: "Course management", default: "Enrolled learners" },
  { key: "course.stat_avg_progress", section: "Course management", default: "Avg. progress" },
  { key: "course.settings_section_details", section: "Course management", default: "Course details" },
  { key: "course.settings_section_cover_image", section: "Course management", default: "Cover image" },
  { key: "course.settings_section_dates", section: "Course management", default: "Open / close dates" },
  { key: "course.completion_rules_heading", section: "Course management", default: "Course completion rules" },
  { key: "course.groups_heading", section: "Course management", default: "Groups / cohorts" },
  { key: "course.enrolment_methods_heading", section: "Course management", default: "Enrolment methods" },
  { key: "course.gradebook_heading", section: "Course management", default: "Gradebook" },
  { key: "course.module_completion_heading", section: "Course management", default: "Module completion" },
  { key: "course.quiz_grading_heading", section: "Course management", default: "Quiz & video-question grading" },
  { key: "course.change_log_heading", section: "Course management", default: "Change log" },
  { key: "course.completes_when_heading", section: "Course management", default: "Course completes when…" },
  { key: "course.final_step_certificate_heading", section: "Course management", default: "Final step — certificate (optional)" },
  { key: "course.copy_move_heading", section: "Course management", default: "Copy / move this course" },
  { key: "course.add_module_button", section: "Course management", default: "Add module" },
  // Org Admin's own course-management page (courses/[id]/page.tsx)
  { key: "course.tab_course", section: "Course management", default: "Course" },
  { key: "course.tab_settings", section: "Course management", default: "Settings" },
  { key: "course.tab_participants", section: "Course management", default: "Participants" },
  { key: "course.tab_grades", section: "Course management", default: "Grades" },
  { key: "course.tab_announcements", section: "Course management", default: "Announcements" },
  { key: "course.tab_reviews", section: "Course management", default: "Reviews" },
  { key: "course.tab_activity", section: "Course management", default: "Activity" },
  { key: "course.tab_more", section: "Course management", default: "More" },
  // Org Admin's "preview as a learner" page (courses/[id]/preview/page.tsx)
  { key: "course_preview.tab_summary", section: "Course preview", default: "AI summary" },
  // Notifications page tabs
  { key: "notifications.tab_smtp", section: "Notifications tabs", default: "Email delivery" },
  { key: "notifications.tab_templates", section: "Notifications tabs", default: "Templates" },
  { key: "notifications.tab_rules", section: "Notifications tabs", default: "Reminder rules" },
  { key: "notifications.tab_log", section: "Notifications tabs", default: "Sent mail log" },
  { key: "notifications.tab_whatsapp", section: "Notifications tabs", default: "WhatsApp" },
  { key: "notifications.tab_whatsapp_log", section: "Notifications tabs", default: "WhatsApp log" },
  // Recognition page tabs
  { key: "recognition.tab_skills", section: "Recognition tabs", default: "Skills" },
  { key: "recognition.tab_badges", section: "Recognition tabs", default: "Badges" },
  { key: "recognition.tab_certificates", section: "Recognition tabs", default: "Certificates" },
  { key: "recognition.tab_leaderboard", section: "Recognition tabs", default: "Leaderboard" },
  { key: "recognition.tab_gaps", section: "Recognition tabs", default: "Gap analysis" },
  // Org Settings page's own card headings
  { key: "settings.billing_details", section: "Org Settings", default: "Billing details" },
  { key: "settings.razorpay_gateway", section: "Org Settings", default: "Payment gateway (Razorpay)" },
  { key: "settings.language_customisation", section: "Org Settings", default: "Language customisation" },
  { key: "settings.live_classes_heading", section: "Org Settings", default: "Live Classes (BigBlueButton / Zoom)" },
  { key: "settings.bigbluebutton_heading", section: "Org Settings", default: "BigBlueButton" },
  { key: "settings.zoom_heading", section: "Org Settings", default: "Zoom (Server-to-Server OAuth app)" },
  { key: "settings.danger_zone", section: "Org Settings", default: "Danger zone" },
  // Users & Access page
  { key: "users.create_user_heading", section: "Users & Access", default: "Create a user" },
  { key: "users.qr_scan_heading", section: "Users & Access", default: "Scan to join" },
  { key: "users.all_users_label", section: "Users & Access", default: "All users" },
  { key: "users.active_label", section: "Users & Access", default: "active" },
];

export const UI_STRING_DEFAULTS: Record<string, string> = Object.fromEntries(
  UI_STRINGS.map((s) => [s.key, s.default]),
);
