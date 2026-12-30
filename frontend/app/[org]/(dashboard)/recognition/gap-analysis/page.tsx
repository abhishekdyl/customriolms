"use client";

import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, RECOGNITION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { GapAnalysisTab } from "@/components/shell/recognition/gap-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function SkillsGapAnalysisPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.skills_gap_analysis");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={RECOGNITION_TABS} />
        <GapAnalysisTab />
      </div>
    </div>
  );
}
