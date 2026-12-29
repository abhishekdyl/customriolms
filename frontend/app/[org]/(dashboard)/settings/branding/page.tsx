"use client";
import { use } from "react";
import { OrgSettingsTabs } from "@/components/shell/settings/org-settings-tabs";
import { BrandingTabs } from "@/components/shell/settings/branding/branding-tabs";

export default function SettingsBrandingPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  return (
    <div className="max-w-[860px] overflow-auto p-5 md:p-8">
      <OrgSettingsTabs org={orgSlug} />
      <BrandingTabs />
    </div>
  );
}
