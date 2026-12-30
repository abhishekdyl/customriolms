"use client";

import { use, useState } from "react";
import type { ComponentType } from "react";
import { Award, FileBarChart, FileStack, Layers, Target } from "lucide-react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, REPORTS_TABS } from "@/components/shell/settings/org-settings-tabs";
import { CombineReportsPanel } from "@/components/shell/reports/combine-reports-panel";
import { CourseProgressReportPanel } from "@/components/shell/reports/course-progress-report-panel";
import { CertificatesGivenReportPanel } from "@/components/shell/reports/certificates-given-report-panel";
import { ResourcesUsedReportPanel } from "@/components/shell/reports/resources-used-report-panel";
import { SkillAchievementReportPanel } from "@/components/shell/reports/skill-achievement-report-panel";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

type ReportType = "combine" | "course_progress" | "certificates_given" | "resources_used" | "skill_gaps";
const TYPES: [ReportType, string, ComponentType<{ size?: number; className?: string }>][] = [
  ["combine", "all_reports.type_combine", Layers],
  ["course_progress", "all_reports.type_course_progress", FileBarChart],
  ["certificates_given", "all_reports.type_certificates_given", Award],
  ["resources_used", "all_reports.type_resources_used", FileStack],
  ["skill_gaps", "all_reports.type_skill_gaps", Target],
];

/** The new "All Reports" page — a 5-report-type switcher. Combine
 * Reports reuses the exact same panel the standalone Analytics page
 * renders (same component, same data); the other 4 are genuinely new
 * reports built this session — see backend/app/services/admin_reports_
 * service.py's own module docstring for what each one shows and why,
 * and the conversation that scoped them (5 report types the user
 * described, Active Users dropped, each exporting to CSV + Excel). */
export default function AllReportsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const str = useStr();
  const pageTitle = useUIString("nav.all_reports");
  const pageDescription = useUIString("all_reports.page_description");
  const [type, setType] = useState<ReportType>("combine");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={REPORTS_TABS} />
        <p className="mb-4 text-[11.5px] text-ink-faint">{pageDescription}</p>
        <div className="flex flex-col md:flex-row md:flex-wrap gap-1.5 md:gap-0 p-1 mb-6 bg-line-soft rounded-[10px] w-full md:w-fit">
          {TYPES.map(([id, labelKey, Icon]) => (
            <button
              key={id} type="button" onClick={() => setType(id)}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg ${type === id ? "bg-surface" : ""}`}
            >
              <Icon size={13} className={type === id ? "text-primary" : "text-ink-faint"} />
              <span className={`whitespace-nowrap text-[12.5px] ${type === id ? "text-ink font-semibold" : "text-ink-faint"}`}>{str(labelKey)}</span>
            </button>
          ))}
        </div>

        {type === "combine" && <CombineReportsPanel />}
        {type === "course_progress" && <CourseProgressReportPanel />}
        {type === "certificates_given" && <CertificatesGivenReportPanel />}
        {type === "resources_used" && <ResourcesUsedReportPanel />}
        {type === "skill_gaps" && <SkillAchievementReportPanel />}
      </div>
    </div>
  );
}
