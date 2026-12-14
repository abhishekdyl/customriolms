"use client";
import Link from "next/link";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/** Small "Org Settings / <submenu>" trail shown at the top of every Org
 * Settings sub-page, so it's clear which submenu item you're on even
 * though the sidebar already shows it too (Settings page was split
 * into one page per submenu item — see components/shell/sidebar.tsx's
 * WordPress-admin-style submenu under "Org Settings"). The General
 * page (this section's default/index route) omits the trailing part
 * since "Org Settings" alone already names it. */
export function SettingsBreadcrumb({ org, subLabelKey }: { org: string; subLabelKey?: string }) {
  const orgSettingsLabel = useUIString("nav.org_settings");
  const subLabel = useUIString(subLabelKey ?? "nav.org_settings");
  return (
    <div className="mb-3 flex items-center gap-1.5 text-[12.5px] text-ink-faint">
      <Link href={`/${org}/settings`} className="hover:text-ink-soft">
        {orgSettingsLabel}
      </Link>
      {subLabelKey && (
        <>
          <span>/</span>
          <span className="text-ink-soft">{subLabel}</span>
        </>
      )}
    </div>
  );
}
