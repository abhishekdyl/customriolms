"use client";

import { use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, REPORTS_TABS } from "@/components/shell/settings/org-settings-tabs";
import { useTeams } from "@/lib/hooks/use-teams";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { CombineReportsPanel } from "@/components/shell/reports/combine-reports-panel";

/** Org-wide (or, for a Team Lead, team-scoped) Analytics page — headline
 * numbers, a per-course performance table, and a short activity trend,
 * all computed live from real course/module/quiz/certificate data (see
 * report_service.py — nothing here is estimated). The body itself
 * (CombineReportsPanel) also renders as the "Combine Reports" tab inside
 * the new All Reports page — see that component's own docstring. */
export default function ReportsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const teamId = searchParams.get("team");
  const { data: teams } = useTeams();
  const teamName = teamId ? teams?.find((t) => t.id === teamId)?.name : null;
  const pageTitle = useUIString("nav.analytics");

  const clearTeamFilter = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("team");
    router.push(params.toString() ? `?${params.toString()}` : "?");
  };

  return (
    <div className="flex h-screen min-w-0 flex-1 flex-col">
      <Topbar title={pageTitle} />
      <div className="flex-1 overflow-auto p-5 md:p-8">
        <SectionTabs org={orgSlug} tabs={REPORTS_TABS} />
        <CombineReportsPanel teamId={teamId} teamName={teamName} onClearTeam={clearTeamFilter} />
      </div>
    </div>
  );
}
