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

function TabLabel({ labelKey }: { labelKey: string }) {
  return <>{useUIString(labelKey)}</>;
}

export function SectionTabs({ org, tabs }: { org: string; tabs: SectionTab[] }) {
  const pathname = usePathname();
  const base = `/${org}`;
  // Exact match only for /settings itself (General Settings) — it's a
  // prefix of every other /settings/* route, so a startsWith check here
  // would wrongly also highlight it while on, say, /settings/billing —
  // same exact-vs-prefix distinction the sidebar's own submenu makes.
  const isActive = (href: string) => {
    const full = `${base}${href}`;
    return href === "/settings" ? pathname === full : pathname === full || pathname.startsWith(`${full}/`);
  };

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
