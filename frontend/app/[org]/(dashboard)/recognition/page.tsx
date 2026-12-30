"use client";

import { use, useState } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, RECOGNITION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { SkillsTab } from "@/components/shell/recognition/skills-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

// Skills & Competencies — one of 5 pages split out of this file's old
// 5-tab layout (Skills/Badges/Certificates/Leaderboard/Gap analysis),
// regrouped under the "Recognition & Engagement" sidebar item; see
// components/shell/settings/org-settings-tabs.tsx's RECOGNITION_TABS
// for the other 4. Each keeps its own Topbar search box exactly as
// the combined page did, now scoped to just its own tab's content.
export default function RecognitionSkillsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const [search, setSearch] = useState("");
  const pageTitle = useUIString("nav.skills_competencies");
  const searchPlaceholder = useUIString("recognition.search_placeholder");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} search={search} onSearch={setSearch} placeholder={searchPlaceholder} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={RECOGNITION_TABS} />
        <SkillsTab query={search} />
      </div>
    </div>
  );
}
