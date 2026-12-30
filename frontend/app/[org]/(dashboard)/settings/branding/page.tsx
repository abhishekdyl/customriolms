"use client";
import { use } from "react";
import { SectionTabs, WEBSITE_APPEARANCE_TABS } from "@/components/shell/settings/org-settings-tabs";
import { BrandingTabs } from "@/components/shell/settings/branding/branding-tabs";

export default function SettingsBrandingPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  return (
    <div className="max-w-[860px] overflow-auto p-5 md:p-8">
      <SectionTabs org={orgSlug} tabs={WEBSITE_APPEARANCE_TABS} />
      <BrandingTabs />
    </div>
  );
}
