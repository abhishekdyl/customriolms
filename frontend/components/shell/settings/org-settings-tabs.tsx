"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { cn } from "@/lib/utils";

/** A pill tab bar shared by every page within ONE sidebar group — e.g.
 * Organization Settings' own 4 pages, or Integrations' own 2 — so each
 * group reads as one page with tabs, same idea as the old
 * SettingsBreadcrumb it replaced, just generalized (was a single
 * hardcoded 9-tab list mixing three different sidebar groups together;
 * see components/shell/sidebar.tsx's SETTINGS_SUBMENU/
 * INTEGRATIONS_SUBMENU/WEBSITE_APPEARANCE_SUBMENU, which these three
 * exported tab sets now mirror 1:1). Each tab is still its own route
 * (deep-linkable, sidebar highlighting unchanged) — this bar is just a
 * second, in-page way to switch between them. */
export type SectionTab = { href: string; labelKey: string };

export const ORG_SETTINGS_TABS: SectionTab[] = [
  { href: "/settings", labelKey: "nav.settings_general" },
  { href: "/settings/billing", labelKey: "nav.settings_org_details" },
  { href: "/settings/language", labelKey: "nav.settings_language" },
  { href: "/settings/danger-zone", labelKey: "nav.settings_danger_zone" },
];

export const INTEGRATIONS_TABS: SectionTab[] = [
  { href: "/settings/payment-gateway", labelKey: "nav.settings_payment_gateway" },
  { href: "/settings/live-classes", labelKey: "nav.settings_live_classes" },
];

// Landing Page and Help & Support Page are included here as links for
// discoverability/navigation consistency (same as every tab), but each
// keeps its own full-screen layout (drag-and-drop section builder,
// ticket thread view) rather than rendering inside this card-based
// shell — so only the Branding page actually shows this particular bar
// today; the other two routes just don't render one back.
export const WEBSITE_APPEARANCE_TABS: SectionTab[] = [
  { href: "/landing-page", labelKey: "nav.landing_page" },
  { href: "/settings/branding", labelKey: "nav.settings_branding" },
  { href: "/support", labelKey: "nav.support" },
];

// User Management — mirrors sidebar.tsx's USER_MANAGEMENT_SUBMENU 1:1.
// All 7 pages render this bar, same as every other group here, even
// though Teams/Roles keep their own pre-existing full layouts rather
// than this card-based shell.
export const USER_MANAGEMENT_TABS: SectionTab[] = [
  { href: "/users", labelKey: "nav.users" },
  { href: "/users/create", labelKey: "nav.users_create" },
  { href: "/users/bulk-invite", labelKey: "nav.users_bulk_invite" },
  { href: "/users/access", labelKey: "nav.users_access" },
  { href: "/teams", labelKey: "nav.teams" },
  { href: "/roles", labelKey: "nav.roles" },
  { href: "/users/custom-fields", labelKey: "nav.profile_fields" },
];

// Learning Management — mirrors sidebar.tsx's LEARNING_MANAGEMENT_SUBMENU
// 1:1. Courses/[id] (a single course's own detail page) deliberately
// has no entry here — it's a drill-down from All Courses, not a
// sibling section of it.
export const LEARNING_MANAGEMENT_TABS: SectionTab[] = [
  { href: "/courses", labelKey: "nav.courses" },
  { href: "/categories", labelKey: "nav.course_categories" },
  { href: "/courses/add", labelKey: "nav.courses_add" },
  { href: "/courses/custom-fields", labelKey: "nav.course_fields" },
  { href: "/course-groups", labelKey: "nav.course_groups" },
  { href: "/question-banks", labelKey: "nav.question_banks" },
  { href: "/live-classes", labelKey: "nav.live_classes" },
  { href: "/assessments", labelKey: "nav.assessments" },
  { href: "/assessments/add", labelKey: "nav.assessments_add" },
];

// Recognition & Engagement — mirrors sidebar.tsx's RECOGNITION_SUBMENU
// 1:1. Each of the 5 former recognition/page.tsx tabs is now its own
// route (same components, unchanged props); /recognition itself is
// Skills & Competencies.
export const RECOGNITION_TABS: SectionTab[] = [
  { href: "/recognition", labelKey: "nav.skills_competencies" },
  { href: "/recognition/gap-analysis", labelKey: "nav.skills_gap_analysis" },
  { href: "/recognition/badges", labelKey: "nav.badges" },
  { href: "/recognition/certificates", labelKey: "nav.certificates" },
  { href: "/recognition/leaderboard", labelKey: "nav.leaderboards" },
];

// Reports & Analytics — mirrors sidebar.tsx's REPORTS_SUBMENU 1:1.
// Report Builder was dropped entirely (see sidebar.tsx's REPORTS_SUBMENU
// comment), so just these 2.
export const REPORTS_TABS: SectionTab[] = [
  { href: "/reports", labelKey: "nav.analytics" },
  { href: "/reports/all", labelKey: "nav.all_reports" },
];

// Communication & Notifications — mirrors sidebar.tsx's
// COMMUNICATION_SUBMENU 1:1. Each of the 5 former notifications/page.tsx
// tabs is now its own route (same components, unchanged props);
// /notifications itself is Email Delivery.
export const COMMUNICATION_TABS: SectionTab[] = [
  { href: "/notifications", labelKey: "nav.email_delivery" },
  { href: "/notifications/templates", labelKey: "nav.email_templates" },
  { href: "/notifications/log", labelKey: "nav.email_log" },
  { href: "/notifications/whatsapp", labelKey: "nav.whatsapp" },
  { href: "/notifications/whatsapp-log", labelKey: "nav.whatsapp_log" },
];

function TabLabel({ labelKey }: { labelKey: string }) {
  return <>{useUIString(labelKey)}</>;
}

export function SectionTabs({ org, tabs }: { org: string; tabs: SectionTab[] }) {
  const pathname = usePathname();
  const base = `/${org}`;
  // Picks the single BEST-matching tab (longest href that's an exact or
  // path-prefix match) rather than checking each tab independently —
  // needed wherever one tab's href is itself a prefix of another's in
  // the same group (/settings vs /settings/billing, or /users vs
  // /users/create) so only the more specific one highlights while the
  // shorter one doesn't also light up as a false-positive prefix match.
  const bestMatch = tabs.reduce<SectionTab | null>((best, t) => {
    const full = `${base}${t.href}`;
    const matches = pathname === full || pathname.startsWith(`${full}/`);
    if (!matches) return best;
    if (!best || t.href.length > best.href.length) return t;
    return best;
  }, null);
  const isActive = (href: string) => bestMatch?.href === href;

  return (
    <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-line-soft pb-3">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={`${base}${t.href}`}
          className={cn(
            "rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors",
            isActive(t.href) ? "bg-primary text-white" : "text-ink-soft hover:bg-line-soft",
          )}
        >
          <TabLabel labelKey={t.labelKey} />
        </Link>
      ))}
    </div>
  );
}

/** Thin convenience wrapper for the common case (Organization Settings'
 * own 4 pages) so most call sites don't need to import SectionTabs +
 * ORG_SETTINGS_TABS separately. */
export function OrgSettingsTabs({ org }: { org: string }) {
  return <SectionTabs org={org} tabs={ORG_SETTINGS_TABS} />;
}
