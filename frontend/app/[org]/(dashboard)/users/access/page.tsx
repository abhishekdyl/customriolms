"use client";
import { use } from "react";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { UserAccessTable } from "@/components/shell/users/user-access-table";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function UserAccessPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.users_access");
  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />
      <UserAccessTable />
    </div>
  );
}
