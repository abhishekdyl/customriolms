"use client";
import { use } from "react";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { UsersDirectoryTable } from "@/components/shell/users/users-directory-table";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/** All Users — a plain roster (was the old single Users & Access page's
 * entire grab-bag of a table + two invite tools + a bulk-action bar +
 * a custom-fields card). See user-access-table.tsx, create-user-card.tsx,
 * bulk-invite-card.tsx and custom-fields-card.tsx for where the rest of
 * that went. */
export default function UsersPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.users");
  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />
      <UsersDirectoryTable />
    </div>
  );
}
