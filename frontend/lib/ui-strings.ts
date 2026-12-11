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
];

export const UI_STRING_DEFAULTS: Record<string, string> = Object.fromEntries(
  UI_STRINGS.map((s) => [s.key, s.default]),
);
