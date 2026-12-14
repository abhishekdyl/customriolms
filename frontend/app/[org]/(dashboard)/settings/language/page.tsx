"use client";
import { use } from "react";
import { LanguageCustomisationCard } from "@/components/shell/settings/cards";
import { SettingsBreadcrumb } from "@/components/shell/settings/breadcrumb";

// The "Language" submenu item the user asked for — the Language
// Customisation editor on its own dedicated page, out of the General
// settings page's long scroll (see sidebar.tsx's SETTINGS_SUBMENU).
export default function SettingsLanguagePage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  return (
    <div className="max-w-[760px] overflow-auto p-5 md:p-8">
      <SettingsBreadcrumb org={orgSlug} subLabelKey="nav.settings_language" />
      <LanguageCustomisationCard />
    </div>
  );
}
