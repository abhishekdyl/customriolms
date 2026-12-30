"use client";

import { use, useState } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, RECOGNITION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { BadgesTab } from "@/components/shell/recognition/badges-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function RecognitionBadgesPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const [search, setSearch] = useState("");
  const pageTitle = useUIString("nav.badges");
  const searchPlaceholder = useUIString("recognition.search_placeholder");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} search={search} onSearch={setSearch} placeholder={searchPlaceholder} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={RECOGNITION_TABS} />
        <BadgesTab query={search} />
      </div>
    </div>
  );
}
