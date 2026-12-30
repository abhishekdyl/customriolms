"use client";
import { use } from "react";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { CustomFieldsCard } from "@/components/shell/users/custom-fields-card";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { hasCapability } from "@/lib/capabilities";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function CustomProfileFieldsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const { data: me } = useCurrentUser();
  const canManage = hasCapability(me, "profile_fields.manage");
  const pageTitle = useUIString("nav.profile_fields");
  return (
    <div className="p-8 max-w-2xl">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />
      <CustomFieldsCard canManage={canManage} />
    </div>
  );
}
