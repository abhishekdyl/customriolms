"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Users, BookOpen, Sparkles, Bell, Building2, LayoutDashboard, Server, LogOut, History, BarChart3, CreditCard, LifeBuoy, Activity, Globe, ChevronDown, PanelLeftClose, PanelLeftOpen, Ticket, Plug } from "lucide-react";
import { useCurrentUser, useLogout } from "@/lib/hooks/use-auth";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { cn } from "@/lib/utils";
import type { RoleName } from "@/lib/types";

type NavSubItem = { href: string; label: string };
type NavItem = { href: string; label: string; icon: typeof Users; capability?: string | string[]; subItems?: NavSubItem[] };

// WordPress-admin-style submenu: by default only the parent item shows;
// once you're anywhere under its route it expands to list these right
// below it in the sidebar, and the current sub-page highlights within
// that list — this is what replaced the old single, very-long-scrolling
// Settings page (each item below got its own /settings/* route; see
// app/[org]/(dashboard)/settings/*). Same pattern reused for every
// group below, not just Organization Settings.
//
// Organization Settings — trimmed to just the 4 items the user's
// 11-section hierarchy puts here; Branding moved to Website & Appearance
// and Payment Gateway/Live Class Integration moved to Integrations (see
// those submenus below). /settings/billing's route is unchanged — it's
// the same BillingDetailsCard (legal name/GSTIN/address/etc.), just
// relabeled "Organization Details" now that it's grouped here instead
// of under a "Billing" concept (org-wide payments live under Billing &
// Payments > Organization/Course Billing instead).
// User Management — the old single "Users & Access" page (one 1105-line
// component doing five different jobs at once) split into its own
// standalone route per leaf the user's hierarchy names, plus Teams and
// Roles & Permissions (already their own pages, just regrouped in here
// instead of being separate top-level items). All Users is now a plain
// read-only roster; the per-row role/team/status editing that used to
// live inline in that same table moved to User Access Management
// instead (see components/shell/users/users-directory-table.tsx vs
// user-access-table.tsx) — Allowed Email Domains came along with it,
// since restricting who can join is an access-control policy too, not a
// roster concern. Create User and Bulk Invite Learners split the old
// page's two other "add a person" tools apart (single form + QR codes
// vs CSV upload). Roles & Permissions is ORG_ADMIN-only, same as
// before — see ORG_ADMIN_ONLY_HREFS/stripOrgAdminOnlySubItems below.
const USER_MANAGEMENT_SUBMENU: NavSubItem[] = [
  { href: "/users", label: "All Users" },
  { href: "/users/create", label: "Create User" },
  { href: "/users/bulk-invite", label: "Bulk Invite Learners" },
  { href: "/users/access", label: "User Access Management" },
  { href: "/teams", label: "Teams" },
  { href: "/roles", label: "Roles & Permissions" },
  { href: "/users/custom-fields", label: "Custom Profile Fields" },
];

// Learning Management — Courses split into its own leaves (All
// Courses/Course Categories/Add Course/Custom Course Fields, per the
// hierarchy's own sub-grouping — flattened to one level here, same as
// every other 3-level group above), plus Course Groups (now org-wide,
// see lib/hooks/use-course-groups-admin.ts), Question Bank (renamed
// from "Question Banks") and Live Classes (both already their own
// pages, just regrouped in here), and Assessments — the Independent
// Assessment Management System's own All Assessments list. "New
// Assessment" on that list page navigates to its own real page
// (assessments/add/page.tsx) — not a popup/modal — but that page is
// still not its own nav tab/entry here, same drill-down relationship
// Courses' own "Add Course" has to "All Courses"; a row's own detail
// page (assessments/[id].tsx) is reached by clicking it, same pattern
// again. Backend built across Phases 1-3, admin UI Phase 4.
const LEARNING_MANAGEMENT_SUBMENU: NavSubItem[] = [
  { href: "/courses", label: "All Courses" },
  { href: "/categories", label: "Course Categories" },
  { href: "/courses/add", label: "Add Course" },
  { href: "/courses/custom-fields", label: "Custom Course Fields" },
  { href: "/course-groups", label: "Course Groups" },
  { href: "/question-banks", label: "Question Bank" },
  { href: "/live-classes", label: "Live Classes" },
  { href: "/assessments", label: "Assessments" },
];

// Recognition & Engagement — the old recognition/page.tsx's own 5
// in-page tabs (Skills/Badges/Certificates/Leaderboard/Gap analysis),
// each now its own route; Skills & Competencies is the parent /recognition
// page itself (see nav.recognition's comment in ui_strings.py for why
// that one key covers both this group's label and nothing else —
// there's no separate per-tab nav.* reuse the way nav.courses/
// nav.users had one each).
const RECOGNITION_SUBMENU: NavSubItem[] = [
  { href: "/recognition", label: "Skills & Competencies" },
  { href: "/recognition/gap-analysis", label: "Skills Gap Analysis" },
  { href: "/recognition/badges", label: "Badges" },
  { href: "/recognition/certificates", label: "Certificates" },
  { href: "/recognition/leaderboard", label: "Leaderboards" },
];

// Reports & Analytics — the old standalone /reports page (now "Analytics",
// text updated via nav.analytics — see ui_strings.py's own comment on
// why this didn't just reuse nav.reports) plus a new "All Reports" page
// (5-report-type switcher: Combine Reports/Course Progress/Certificates
// Given/Resources Used/Skill Gaps — see app/[org]/(dashboard)/reports/
// all/page.tsx). Report Builder was dropped from the user's own
// hierarchy entirely (not deferred — removed), and Analytics is slated
// to become AI-based later; neither is reflected here yet.
const REPORTS_SUBMENU: NavSubItem[] = [
  { href: "/reports", label: "Analytics" },
  { href: "/reports/all", label: "All Reports" },
];

// Communication & Notifications — the old notifications/page.tsx's own
// 5 in-page tabs (Email delivery/templates/log, WhatsApp/WhatsApp log),
// each now its own route; Email Delivery is the parent /notifications
// page itself, same "parent IS its first sub-page" pattern as Learning
// Management/User Management/Reports & Analytics above.
const COMMUNICATION_SUBMENU: NavSubItem[] = [
  { href: "/notifications", label: "Email Delivery" },
  { href: "/notifications/templates", label: "Email Templates" },
  { href: "/notifications/log", label: "Email Log" },
  { href: "/notifications/whatsapp", label: "WhatsApp" },
  { href: "/notifications/whatsapp-log", label: "WhatsApp Log" },
];

const SETTINGS_SUBMENU: NavSubItem[] = [
  { href: "/settings", label: "General Settings" },
  { href: "/settings/billing", label: "Organization Details" },
  { href: "/settings/language", label: "Language & Localization" },
  { href: "/settings/danger-zone", label: "Danger Zone" },
];

// Integrations — carved out of the old Org Settings submenu (same two
// routes, unchanged) since these are 3rd-party API credentials, not
// org-profile settings.
const INTEGRATIONS_SUBMENU: NavSubItem[] = [
  { href: "/settings/payment-gateway", label: "Payment Gateway Configuration" },
  { href: "/settings/live-classes", label: "Live Class Integration" },
];

// Website & Appearance — Landing Page + Branding (both previously
// top-level/under-Settings) plus Support, relabeled "Help & Support
// Page" here per the user's hierarchy (same ticketing feature/route —
// see components/shell/sidebar.tsx's ORG_ADMIN_ONLY_HREFS/
// stripOrgAdminOnlySubItems for why it still needs to stay hidden from
// a custom role even nested here).
const WEBSITE_APPEARANCE_SUBMENU: NavSubItem[] = [
  { href: "/landing-page", label: "Landing Page" },
  { href: "/settings/branding", label: "Branding" },
  { href: "/support", label: "Help & Support Page" },
];

// Security & Audit — just Audit Logs for now (the only item the user's
// hierarchy puts in this section today).
const SECURITY_AUDIT_SUBMENU: NavSubItem[] = [
  { href: "/audit-log", label: "Audit Logs" },
];

// Same pattern as SETTINGS_SUBMENU above, for the Org Admin's
// "Billing & Payments" item (was "Billing/Plan" — Course Coupons folded
// in here too, out of its old standalone top-level slot). Unlike
// Organization Settings (whose parent /settings IS its first sub-page,
// "General Settings"), the parent /billing here is its OWN fourth page —
// just the plan status + change-plan section, nothing money-history-
// shaped — so clicking the "Billing & Payments" heading itself shows
// only that, while these three sub-items are where the actual money
// stuff lives: Organization Billing (the org's own subscription
// payments, at /billing/org), Course Billing (every paid course
// enrolment across the org, at /billing/course — see
// app/[org]/(dashboard)/billing/{org,course}/page.tsx) and Course
// Coupons (/coupons, unchanged route).
const BILLING_SUBMENU: NavSubItem[] = [
  { href: "/billing/org", label: "Organization Billing" },
  { href: "/billing/course", label: "Course Billing" },
  { href: "/coupons", label: "Course Coupons" },
];

// Mirrors navByRole in the approved lms_screens.jsx prototype exactly:
// each role gets its OWN nav, not a filtered subset of one big list.
// Super Admin in particular does NOT see Teams/Courses/Users — those
// are a customer org's own screens, not the platform's. `capability`
// is read for "custom" AND "team_lead" (see navItemsFor) — a Team
// Lead's capabilities can be customized per-org since the built-in-role
// capability overrides feature, so their nav needs to reflect that too,
// not stay frozen to what _TEAM_LEAD_CAPABILITIES grants by default.
const navByRole: Record<RoleName, NavItem[]> = {
  super_admin: [
    { href: "/organizations", label: "Organizations", icon: Building2 },
    { href: "/subscriptions", label: "Subscriptions", icon: CreditCard },
    { href: "/coupons", label: "Coupons", icon: Ticket },
    { href: "/support-tickets", label: "Support Tickets", icon: LifeBuoy },
    { href: "/usage-monitoring", label: "Usage Monitoring", icon: Activity },
    { href: "/platform-settings", label: "Platform Settings", icon: Server },
  ],
  org_admin: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    // Teams/Users & Access/Roles merged into one "User Management" group
    // (see USER_MANAGEMENT_SUBMENU above) — shows if either of their old
    // independent capability gates unlocks it; Roles itself stays
    // ORG_ADMIN-only via ORG_ADMIN_ONLY_HREFS/stripOrgAdminOnlySubItems
    // same as before, just nested now instead of filtered at this
    // top level.
    { href: "/users", label: "User Management", icon: Users, capability: ["teams.view", "users.view"], subItems: USER_MANAGEMENT_SUBMENU },
    // Courses/Question Banks/Live Classes merged into one "Learning
    // Management" group (see LEARNING_MANAGEMENT_SUBMENU above) — shows
    // if any of their old independent capability gates unlocks it.
    {
      href: "/courses", label: "Learning Management", icon: BookOpen,
      capability: ["courses.view", "question_banks.manage", "live_classes.manage"],
      subItems: LEARNING_MANAGEMENT_SUBMENU,
    },
    {
      href: "/recognition", label: "Recognition & Engagement", icon: Sparkles,
      capability: ["badges.view", "skills.view", "certificates.view"],
      subItems: RECOGNITION_SUBMENU,
    },
    {
      href: "/reports", label: "Reports & Analytics", icon: BarChart3,
      capability: "reports.view", subItems: REPORTS_SUBMENU,
    },
    {
      href: "/notifications", label: "Communication & Notifications", icon: Bell,
      capability: "notifications.manage", subItems: COMMUNICATION_SUBMENU,
    },
    // ORG_ADMIN-only, same reasoning as Roles above — Course Coupons
    // folded in as a sub-item (was its own top-level item before).
    { href: "/billing", label: "Billing & Payments", icon: CreditCard, subItems: BILLING_SUBMENU },
    // Help & Support Page (the old standalone "Support" item) is
    // ORG_ADMIN-only even though the group itself isn't — see
    // stripOrgAdminOnlySubItems above for how that's enforced now that
    // it's nested instead of its own top-level item.
    { href: "/landing-page", label: "Website & Appearance", icon: Globe, capability: "org_settings.manage", subItems: WEBSITE_APPEARANCE_SUBMENU },
    { href: "/settings", label: "Organization Settings", icon: Building2, capability: "org_settings.manage", subItems: SETTINGS_SUBMENU },
    { href: "/settings/payment-gateway", label: "Integrations", icon: Plug, capability: "org_settings.manage", subItems: INTEGRATIONS_SUBMENU },
    { href: "/audit-log", label: "Security & Audit", icon: History, capability: "audit_log.view", subItems: SECURITY_AUDIT_SUBMENU },
  ],
  team_lead: [
    { href: "/dashboard", label: "My Team", icon: Users },
    { href: "/courses", label: "Courses", icon: BookOpen },
    { href: "/reports", label: "Reports", icon: BarChart3 },
  ],
  // Dead weight, kept only so the Record<RoleName, ...> type stays
  // total: a learner never reaches this [org]/(dashboard) layout at all —
  // its own AuthGuard only allows org_admin/team_lead/custom, and
  // bounces a learner to roleHome() ("/{org}/learn") before this nav
  // ever renders. The learner's REAL nav (Home/My Courses/Calendar/
  // Progress/Profile) lives in components/learner/learner-nav.tsx.
  learner: [],
  // A custom role's nav is org_admin's list filtered down to whatever
  // its capabilities actually unlock — see navItemsFor. This array is
  // never read directly for "custom" (navItemsFor special-cases it),
  // kept empty only so the Record<RoleName, ...> type stays total.
  custom: [],
};

// Moodle-"Language customisation"-style per-org renameable nav labels
// (see lib/ui-strings.ts) — every item in navByRole above has an entry
// here now (full rollout past the original 3-item pilot). Keyed by the
// item's own hardcoded LABEL TEXT, not its href: several roles reuse
// the same href for differently-worded items (team_lead's "/dashboard"
// is "My Team", org_admin's is "Dashboard"), and label text is already
// unique per distinct string, so this sidesteps that collision with no
// extra guard needed in renameableLabel below.
const NAV_LABEL_KEYS: Record<string, string> = {
  "Dashboard": "nav.dashboard",
  "My Team": "nav.my_team",
  "User Management": "nav.user_management",
  // "Courses" stays here (unchanged) — it's still team_lead's own
  // top-level item label ("My Team" nav's plain Courses link); the
  // ORG_ADMIN side's equivalent item is now "Learning Management"
  // below, and "All Courses" (same nav.courses key, renamed default
  // text) is one of ITS sub-items instead — see
  // LEARNING_MANAGEMENT_SUBMENU_LABEL_KEYS.
  "Courses": "nav.courses",
  "Learning Management": "nav.group_learning_management",
  "Recognition & Engagement": "nav.recognition",
  // team_lead's own separate, simpler top-level item (no subItems) —
  // org_admin's equivalent is "Reports & Analytics" just below, a
  // distinct label/key pair so customizing one never touches the other.
  "Reports": "nav.reports",
  "Reports & Analytics": "nav.group_reports_analytics",
  "Communication & Notifications": "nav.notifications",
  "Billing & Payments": "nav.billing",
  "Website & Appearance": "nav.group_website_appearance",
  "Organization Settings": "nav.org_settings",
  "Integrations": "nav.group_integrations",
  "Security & Audit": "nav.group_security_audit",
};

// Same renameable-label pattern as NAV_LABEL_KEYS, for every group's own
// sub-item labels (keyed by label text — no href collision risk since
// each sub-item's label text is unique across all the groups below).
const SETTINGS_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "Branding": "nav.settings_branding",
  "General Settings": "nav.settings_general",
  "Organization Details": "nav.settings_org_details",
  "Payment Gateway Configuration": "nav.settings_payment_gateway",
  "Live Class Integration": "nav.settings_live_classes",
  "Language & Localization": "nav.settings_language",
  "Danger Zone": "nav.settings_danger_zone",
  "Landing Page": "nav.landing_page",
  "Help & Support Page": "nav.support",
  "Audit Logs": "nav.audit_log",
};

// Same renameable-label pattern, for BILLING_SUBMENU's own labels.
// Merged with SETTINGS_SUBMENU_LABEL_KEYS below since the sidebar looks
// up a sub-item's label by text across all subItems generically, not
// per-parent — see the merged SUBMENU_LABEL_KEYS use further down.
const BILLING_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "Organization Billing": "nav.billing_org",
  "Course Billing": "nav.billing_course",
  "Course Coupons": "nav.course_coupons",
};
// Same renameable-label pattern, for USER_MANAGEMENT_SUBMENU's own
// labels. "All Users" and "Roles & Permissions" deliberately reuse the
// existing nav.users/nav.roles keys (now updated to these new default
// texts) rather than adding new ones — same "page heading and nav label
// must say the same thing" reasoning as nav.billing's reuse above.
const USER_MANAGEMENT_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "All Users": "nav.users",
  "Create User": "nav.users_create",
  "Bulk Invite Learners": "nav.users_bulk_invite",
  "User Access Management": "nav.users_access",
  "Teams": "nav.teams",
  "Roles & Permissions": "nav.roles",
  "Custom Profile Fields": "nav.profile_fields",
};
// Same renameable-label pattern, for LEARNING_MANAGEMENT_SUBMENU's own
// labels. "All Courses"/"Question Bank"/"Live Classes" reuse the
// existing nav.courses/nav.question_banks/nav.live_classes keys (the
// first two with updated default text) — same reuse reasoning as
// nav.users/nav.billing above; nav.courses is ALSO still team_lead's
// own top-level "Courses" label (see NAV_LABEL_KEYS), so its one
// default-text change is shared by both.
const LEARNING_MANAGEMENT_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "All Courses": "nav.courses",
  "Course Categories": "nav.course_categories",
  "Add Course": "nav.courses_add",
  "Custom Course Fields": "nav.course_fields",
  "Course Groups": "nav.course_groups",
  "Question Bank": "nav.question_banks",
  "Live Classes": "nav.live_classes",
  "Assessments": "nav.assessments",
};
// Same renameable-label pattern, for RECOGNITION_SUBMENU's own labels —
// all 5 are brand new keys (the old combined page had no top-level nav
// entries for its tabs to reuse, unlike nav.courses/nav.users above).
const RECOGNITION_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "Skills & Competencies": "nav.skills_competencies",
  "Skills Gap Analysis": "nav.skills_gap_analysis",
  "Badges": "nav.badges",
  "Certificates": "nav.certificates",
  "Leaderboards": "nav.leaderboards",
};
// Same renameable-label pattern, for REPORTS_SUBMENU's own labels.
// "Analytics" is a NEW key (nav.analytics), not a reuse of nav.reports —
// see nav.reports' own comment in ui_strings.py for why.
const REPORTS_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "Analytics": "nav.analytics",
  "All Reports": "nav.all_reports",
};
// Same renameable-label pattern, for COMMUNICATION_SUBMENU's own labels —
// all 5 are brand new keys, same reasoning as RECOGNITION_SUBMENU_LABEL_
// KEYS (the old combined page's own notifications.tab_* keys are left
// orphaned rather than reused, for the same consistency reason).
const COMMUNICATION_SUBMENU_LABEL_KEYS: Record<string, string> = {
  "Email Delivery": "nav.email_delivery",
  "Email Templates": "nav.email_templates",
  "Email Log": "nav.email_log",
  "WhatsApp": "nav.whatsapp",
  "WhatsApp Log": "nav.whatsapp_log",
};
const SUBMENU_LABEL_KEYS: Record<string, string> = {
  ...SETTINGS_SUBMENU_LABEL_KEYS, ...BILLING_SUBMENU_LABEL_KEYS, ...USER_MANAGEMENT_SUBMENU_LABEL_KEYS, ...LEARNING_MANAGEMENT_SUBMENU_LABEL_KEYS,
  ...RECOGNITION_SUBMENU_LABEL_KEYS, ...REPORTS_SUBMENU_LABEL_KEYS, ...COMMUNICATION_SUBMENU_LABEL_KEYS,
};

// Never delegatable to anyone but the fixed Org Admin role itself —
// excluded from both a custom role's filtered nav and a Team Lead's,
// however broad their capabilities get (see custom_roles.py's own
// role-definition privilege-escalation guard for the same rule
// server-side).
const ORG_ADMIN_ONLY_HREFS = new Set(["/roles", "/billing", "/support"]);

const SIDEBAR_COLLAPSED_KEY = "sidebar_collapsed";
// Collapsed-mode sub-item flyout's hard cap — kept well under a typical
// viewport height so it reliably fits even clamped near the top of the
// screen; the box scrolls internally (see its own overflow-y-auto)
// rather than growing past this for an org with a lot of sub-items.
const FLYOUT_MAX_HEIGHT = 320;

// The whole "User Management" group (Teams, All Users, etc. — now
// merged under one top-level href, "/users") isn't /dashboard's
// "My Team" — it's the Org Admin's own org-wide team/user management
// screens. Even if an Org Admin grants a Team Lead the underlying
// teams.view/users.view capability (so server-side endpoints work for
// things like the "My Team" page's own add/remove-member controls),
// their sidebar keeps using "My Team" for that, not a second,
// org-wide-shaped group — so it stays off a Team Lead's nav regardless
// of capabilities.
const TEAM_LEAD_HIDDEN_HREFS = new Set(["/users"]);

/** Which top-level item's href is the best (longest) boundary-safe
 * match for the current path. A single per-item `pathname.startsWith
 * (href)` check isn't enough once two items' routes overlap by
 * *nesting*, not just by sharing characters — e.g. "Organization
 * Settings" (href "/settings") and "Integrations" (href
 * "/settings/payment-gateway", since Integrations has no page of its
 * own and reuses its first sub-item's route, same "parent IS its first
 * sub-page" pattern used everywhere else) are not siblings: every one
 * of Integrations' own routes lives *inside* Organization Settings'
 * "/settings" tree. Checking each item in isolation, both match
 * "/settings/payment-gateway" and both light up at once. Picking the
 * longest matching href (here, Integrations') instead of checking each
 * item independently is what a router itself would do for overlapping
 * routes, and is the only way to pick exactly one. A plain prefix check
 * is still right for an item with no subItems and a dynamic child route
 * not listed anywhere (e.g. "/courses/[id]" under "Learning
 * Management"'s "/courses") — there's no more specific sibling href for
 * the longest-match to prefer instead, so it still wins on its own. */
function bestMatchingHref(pathname: string, hrefs: string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.length)) {
      best = href;
    }
  }
  return best;
}

function capabilityUnlocks(item: NavItem, capabilities: string[] | null | undefined): boolean {
  if (!item.capability) return true;
  if (!capabilities) return true; // null = every capability
  const required = Array.isArray(item.capability) ? item.capability : [item.capability];
  return required.some((cap) => capabilities.includes(cap));
}

/** Now that some ORG_ADMIN_ONLY_HREFS (like "/support") live nested
 * inside a group item's subItems rather than as their own top-level
 * item (e.g. Support is now a subItem of "Website & Appearance"), the
 * org-admin-only check has to also strip matching subItems out of a
 * group that otherwise stays visible — not just drop whole top-level
 * items — or a custom role with org_settings.manage would see "Help &
 * Support" leak through under Website & Appearance even though raising
 * a platform ticket is still meant to be non-delegatable. */
function stripOrgAdminOnlySubItems(item: NavItem): NavItem {
  if (!item.subItems) return item;
  return { ...item, subItems: item.subItems.filter((sub) => !ORG_ADMIN_ONLY_HREFS.has(sub.href)) };
}

/** org_admin's nav, filtered to what `capabilities` actually grants —
 * used for both a custom role and (since the built-in-role capability
 * overrides feature) a Team Lead, whose underlying capabilities can
 * now differ from the hardcoded default too. `capabilities === null`
 * means "every capability" (shouldn't happen for either role, but
 * treated as "show everything" just in case rather than hiding the
 * whole sidebar). */
function navItemsFor(role: RoleName, capabilities: string[] | null | undefined): NavItem[] {
  if (role === "custom") {
    return navByRole.org_admin
      .filter((item) => !ORG_ADMIN_ONLY_HREFS.has(item.href) && capabilityUnlocks(item, capabilities))
      .map(stripOrgAdminOnlySubItems);
  }
  if (role === "team_lead") {
    // Dashboard/Courses/Reports always show (team_lead's own base
    // list); anything else org_admin's nav offers shows too, exactly
    // when this Team Lead's own capabilities unlock it — e.g. granting
    // live_classes.manage via Roles now actually surfaces Live Classes
    // here, instead of the capability working server-side with no way
    // to reach it in the UI at all.
    const extras = navByRole.org_admin
      .filter(
        (item) => !ORG_ADMIN_ONLY_HREFS.has(item.href) && !TEAM_LEAD_HIDDEN_HREFS.has(item.href)
          && !navByRole.team_lead.some((base) => base.href === item.href)
          && capabilityUnlocks(item, capabilities),
      )
      .map(stripOrgAdminOnlySubItems);
    return [...navByRole.team_lead, ...extras];
  }
  return navByRole[role];
}

export function Sidebar() {
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  // Click-to-toggle override for a submenu's expand/collapse chevron,
  // keyed by the item's own href. Undefined = no override yet, so it
  // falls back to the default (auto-expanded while on/under that item's
  // route) — same WordPress-admin default as before, just now also
  // independently toggleable by clicking the chevron itself, which
  // doesn't navigate.
  const [expandOverride, setExpandOverride] = useState<Record<string, boolean>>({});
  // Collapsed (icon-only) vs expanded rail — defaults to expanded
  // (today's look), same as before this feature existed. Read from
  // localStorage after mount (not during the initial render) to avoid a
  // server/client hydration mismatch, same pattern impersonation-banner.tsx
  // and guest-guard.tsx already use for their own localStorage reads.
  // Mounted independently in two separate dashboard layouts (org-admin's
  // and the platform one) — sharing the same key is what keeps the
  // choice in sync between them without any shared state/store.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  };

  // Collapsed-mode flyout for an item like "Org Settings" — its
  // sub-items (General/Billing/Payment Gateway/...) have no icons of
  // their own, so there's nothing sensible to show for them in the
  // 68px rail; hovering the parent icon instead pops this list out to
  // its right. Rendered via a portal straight into <body> (not just
  // `position: fixed`) because the sidebar's own framer-motion
  // transform would otherwise make "fixed" relative to IT instead of
  // the viewport, and the scrollable <nav> below would clip anything
  // merely absolutely-positioned.
  const [flyout, setFlyout] = useState<{ item: NavItem; top: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Clamped so the box never starts low enough to run off the bottom
  // of the screen (an item near the end of a long nav, like "Org
  // Settings", otherwise would) — paired with the fixed max-height +
  // overflow-y-auto on the box itself below, for an org with enough
  // sub-items that even a clamped position still isn't tall enough.
  const openFlyout = (item: NavItem, triggerTop: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const top = Math.max(8, Math.min(triggerTop, window.innerHeight - FLYOUT_MAX_HEIGHT - 8));
    setFlyout({ item, top });
  };
  // Small delay so moving the mouse from the icon to the flyout itself
  // (across the gap between them) doesn't close it mid-hop.
  const scheduleCloseFlyout = () => {
    closeTimer.current = setTimeout(() => setFlyout(null), 150);
  };
  // Super Admin isn't a member of any customer org — they always see the
  // platform's own name. Every other role sees THEIR org's name here,
  // so if an Org Admin renames their org on the Settings page, every
  // user in that org sees the new name in the sidebar immediately
  // (useMyOrg's query gets invalidated by that save).
  const { data: myOrg } = useMyOrg(user?.role !== "super_admin");
  const brandName = user?.role === "super_admin" ? "Riosmart LMS" : myOrg?.name || "Riosmart LMS";

  // Every org-scoped role's nav lives under its own org slug (/tech-learning/users,
  // ...) — Super Admin's items (Organizations, Subscriptions, Platform Settings)
  // stay unprefixed, since they aren't a member of any customer org.
  const prefix = user && user.role !== "super_admin" && user.org_slug ? `/${user.org_slug}` : "";
  // Org-admin-renameable nav labels (Language Customisation — see
  // lib/ui-strings.ts) — looked up by the item's own hardcoded label
  // text (see NAV_LABEL_KEYS above for why text, not href).
  const { data: resolvedStrings } = useResolvedUIStrings();
  const renameableLabel = (fallback: string, labelKeys: Record<string, string> = NAV_LABEL_KEYS): string => {
    const key = labelKeys[fallback];
    if (!key) return fallback;
    return resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? fallback;
  };
  const items = user?.role
    ? navItemsFor(user.role, user.capabilities).map((item) => ({
        ...item,
        label: renameableLabel(item.label),
        href: `${prefix}${item.href}`,
        subItems: item.subItems?.map((sub) => ({
          ...sub,
          label: renameableLabel(sub.label, SUBMENU_LABEL_KEYS),
          href: `${prefix}${sub.href}`,
        })),
      }))
    : [];
  const profileHref = `${prefix}/profile`;
  // See bestMatchingHref's own docstring — this is what picks exactly
  // one top-level item active even when two items' routes nest inside
  // each other (Organization Settings "/settings" vs. Integrations
  // "/settings/payment-gateway").
  const activeHref = useMemo(() => bestMatchingHref(pathname, items.map((item) => item.href)), [pathname, items]);

  return (
    <motion.div
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.2 }}
      className={cn(
        // No overflow-hidden here — the collapsed flyout submenu below
        // (for an item like "Org Settings") deliberately renders
        // outside this rail's own narrow width, so it must not get
        // clipped by it.
        "flex h-full flex-shrink-0 flex-col bg-rail transition-[width] duration-200 ease-in-out",
        collapsed ? "w-[68px]" : "w-[232px]"
      )}
    >
      <div className={cn("border-b border-white/10 pb-5 pt-6", collapsed ? "px-0" : "px-5")}>
        <div className={cn("flex items-center gap-2.5", collapsed && "justify-center")}>
          {/* Org's own uploaded logo (Org Settings) takes over this
           * badge once set — Super Admin never has one (brandName stays
           * "Riosmart LMS" for that role, see above), so the letter
           * badge is only ever a fallback for an org that hasn't
           * uploaded a logo yet. */}
          {myOrg?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={myOrg.logo_url} alt="" className="h-7 w-7 flex-shrink-0 rounded-lg object-cover" />
          ) : (
            <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary font-head text-sm font-bold text-white">
              {brandName.charAt(0).toUpperCase()}
            </div>
          )}
          {!collapsed && <span className="truncate font-head text-[15px] text-white">{brandName}</span>}
        </div>
      </div>

      {/* Collapse/expand toggle — own row so it's always reachable
       * regardless of how long the nav list is. Icon flips meaning
       * (PanelLeftClose when expanded = "click to collapse", and vice
       * versa) rather than needing separate copy. */}
      <button
        type="button"
        onClick={toggleCollapsed}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={cn(
          "flex flex-shrink-0 items-center gap-3 border-b border-white/10 py-2.5 text-white/55 hover:text-white",
          collapsed ? "justify-center px-0" : "px-5"
        )}
      >
        {collapsed ? <PanelLeftOpen className="h-[17px] w-[17px]" /> : <PanelLeftClose className="h-[17px] w-[17px]" />}
        {!collapsed && <span className="text-[13px]">Collapse</span>}
      </button>

      {/* min-h-0 is required alongside flex-1 for the overflow-y-auto
       * below to actually scroll instead of pushing the sidebar taller
       * than the viewport — a flex child's default min-height is "auto"
       * (= its content size), which silently defeats overflow clipping
       * unless overridden. Needed once the nav list itself gets long
       * (many roles' items) or "Org Settings"' submenu is expanded. */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pt-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]">
        {items.map((item) => {
          const active = item.href === activeHref;
          // While collapsed there's no room for a submenu, and the
          // chevron has nothing useful to toggle — the parent link
          // still navigates to item.href either way (e.g. "Org
          // Settings" → /settings, same as clicking "General" would).
          const hasSubItems = !collapsed && !!item.subItems?.length;
          // WordPress-admin default: the submenu stays hidden until
          // you're actually on (or under) this item, then expands
          // beneath the parent — but the chevron is its own click
          // target too (see below), so once it's been clicked for this
          // item, that explicit choice wins over the route-based
          // default until clicked again.
          const expanded = hasSubItems && (expandOverride[item.href] ?? active);
          // Collapsed + has sub-items → the native title tooltip is
          // replaced by the flyout instead (both at once would be
          // redundant/overlapping), triggered by hover on this row.
          const collapsedWithSubItems = collapsed && !!item.subItems?.length;
          return (
            <div
              key={item.href}
              className="mb-1"
              onMouseEnter={collapsedWithSubItems ? (e) => openFlyout(item, e.currentTarget.getBoundingClientRect().top) : undefined}
              onMouseLeave={collapsedWithSubItems ? scheduleCloseFlyout : undefined}
            >
              <div
                className={cn(
                  "flex items-center gap-1 rounded text-[13.5px]",
                  active ? "bg-white/8 text-white border-l-2 border-amber" : "text-white/55 border-l-2 border-transparent"
                )}
              >
                <Link
                  href={item.href}
                  title={collapsed && !collapsedWithSubItems ? item.label : undefined}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-3 py-2.5",
                    collapsed ? "justify-center px-0" : hasSubItems ? "pl-3" : "px-3"
                  )}
                >
                  <item.icon className="h-[17px] w-[17px] flex-shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
                {hasSubItems && (
                  <button
                    type="button"
                    onClick={() => setExpandOverride((prev) => ({ ...prev, [item.href]: !expanded }))}
                    className="flex-shrink-0 p-2.5 pl-1"
                    aria-label={expanded ? "Collapse" : "Expand"}
                  >
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
                  </button>
                )}
              </div>
              {expanded && (
                <div className="ml-4 mt-0.5 flex flex-col border-l border-white/10 pl-3.5">
                  {item.subItems!.map((sub) => {
                    // Exact match only — "/settings" (General) is itself
                    // a prefix of every other sub-route's path, so a
                    // startsWith check here would wrongly also highlight
                    // General while on, say, /settings/billing.
                    const subActive = pathname === sub.href;
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        className={cn(
                          "rounded px-2.5 py-2 text-[13px]",
                          subActive ? "text-white" : "text-white/50 hover:text-white/75"
                        )}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {collapsed && flyout && typeof document !== "undefined" && createPortal(
        <div
          style={{ top: flyout.top, maxHeight: FLYOUT_MAX_HEIGHT }}
          className="fixed left-[76px] z-50 w-52 overflow-y-auto rounded-lg border border-white/10 bg-rail py-2 shadow-[0_8px_24px_rgba(0,0,0,0.35)] [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]"
          onMouseEnter={() => openFlyout(flyout.item, flyout.top)}
          onMouseLeave={scheduleCloseFlyout}
        >
          <div className="sticky top-0 bg-rail px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">
            {flyout.item.label}
          </div>
          {flyout.item.subItems!.map((sub) => {
            const subActive = pathname === sub.href;
            return (
              <Link
                key={sub.href}
                href={sub.href}
                className={cn(
                  "block px-3 py-2 text-[13px]",
                  subActive ? "bg-white/8 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
                )}
              >
                {sub.label}
              </Link>
            );
          })}
        </div>,
        document.body
      )}

      <div
        className={cn(
          "flex items-center border-t border-white/10 py-4",
          collapsed ? "flex-col gap-3 px-0" : "gap-2.5 px-5"
        )}
      >
        <Link href={profileHref} className={cn("flex min-w-0 items-center gap-2.5", collapsed ? "flex-col" : "flex-1")} title="Your profile">
          <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-amber font-head text-[11px] font-bold text-white">
            {user?.full_name?.split(" ").map((n) => n[0]).join("") || "…"}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs text-white">{user?.full_name || "Loading…"}</div>
              <div className="text-[11px] text-white/50">{user?.role?.replace("_", " ") || ""}</div>
            </div>
          )}
        </Link>
        <button onClick={logout} title="Log out"><LogOut className="h-4 w-4 text-white/50" /></button>
      </div>
    </motion.div>
  );
}
