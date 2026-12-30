"use client";

import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, COMMUNICATION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { SmtpTab } from "@/components/shell/notifications/smtp-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

// Email Delivery — one of 5 pages split out of this file's old 5-tab
// layout (Email delivery/templates/log, WhatsApp/WhatsApp log),
// regrouped under the "Communication & Notifications" sidebar item;
// see components/shell/settings/org-settings-tabs.tsx's
// COMMUNICATION_TABS for the other 4.
export default function NotificationsEmailDeliveryPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.email_delivery");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={COMMUNICATION_TABS} />
        <SmtpTab />
      </div>
    </div>
  );
}
