"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { cn } from "@/lib/utils";

/** The pill tab bar every Organization Settings sub-page shares —
 * Branding / General / Billing / Payment Gateway / Live Classes /
 * Language / Danger Zone — replacing the old plain text breadcrumb
 * (SettingsBreadcrumb) so the whole area reads as ONE "Organization
 * Settings" page with tabs, same shape as the sidebar's own
 * WordPress-admin-style submenu under "Org Settings" (see
 * components/shell/sidebar.tsx's SETTINGS_SUBMENU, which this list
 * mirrors) rather than a set of unrelated standalone pages. Each tab is
 * still its own route (so it's deep-linkable and the sidebar's own
 * highlighting keeps working unchanged) — this bar is just a second,
 * in-page way to switch between them. Support and Landing page
 * customisation are deliberately NOT tabs here — they're full-screen
 * experiences of their own (ticket thread view, the drag-and-drop
 * section builder) that don't fit a settings-card layout; they stay
 * reachable from their own sidebar items. */
const TABS: { href: string; labelKey: string }[] = [
  { href: "/settings/branding", labelKey: "nav.settings_branding" },
  { href: "/settings", labelKey: "nav.settings_general" },
  { href: "/settings/billing", labelKey: "nav.settings_billing" },
  { href: "/settings/payment-gateway", labelKey: "nav.settings_payment_gateway" },
  { href: "/settings/live-classes", labelKey: "nav.settings_live_classes" },
  { href: "/settings/language", labelKey: "nav.settings_language" },
  { href: "/settings/danger-zone", labelKey: "nav.settings_danger_zone" },
];

function TabLabel({ labelKey }: { labelKey: string }) {
  return <>{useUIString(labelKey)}</>;
}

export function OrgSettingsTabs({ org }: { org: string }) {
  const pathname = usePathname();
  const base = `/${org}`;
  // Exact match only for /settings itself (General) — otherwise General
  // would stay highlighted while on any other sub-tab too, same
  // exact-vs-prefix distinction the sidebar's own submenu already makes.
  const isActive = (href: string) => {
    const full = `${base}${href}`;
    return href === "/settings" ? pathname === full : pathname === full || pathname.startsWith(`${full}/`);
  };

  return (
    <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-line-soft pb-3">
      {TABS.map((t) => (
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
