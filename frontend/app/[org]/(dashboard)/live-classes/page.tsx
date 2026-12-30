"use client";

import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { LiveClassesTab } from "@/components/shell/live-classes/live-classes-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function LiveClassesPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.live_classes");
  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
        <LiveClassesTab />
      </div>
    </div>
  );
}
