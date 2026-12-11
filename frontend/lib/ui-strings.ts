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
  // Learner course view — tabs and buttons
  { key: "learn.tab_modules", section: "Course view", default: "Modules" },
  { key: "learn.tab_quiz", section: "Course view", default: "Quiz" },
  { key: "learn.submit_quiz_button", section: "Course view", default: "Submit quiz" },
  { key: "learn.mark_complete_button", section: "Course view", default: "Mark complete" },
];

export const UI_STRING_DEFAULTS: Record<string, string> = Object.fromEntries(
  UI_STRINGS.map((s) => [s.key, s.default]),
);
