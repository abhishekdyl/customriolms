"use client";

import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, COMMUNICATION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { EmailLogTab } from "@/components/shell/notifications/email-log-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function NotificationsEmailLogPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.email_log");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={COMMUNICATION_TABS} />
        <EmailLogTab />
      </div>
    </div>
  );
}
