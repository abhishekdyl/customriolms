"use client";
import { use } from "react";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { BulkInviteCard } from "@/components/shell/users/bulk-invite-card";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function BulkInvitePage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.users_bulk_invite");
  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />
      <BulkInviteCard />
    </div>
  );
}
