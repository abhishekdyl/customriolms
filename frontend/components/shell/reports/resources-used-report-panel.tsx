"use client";
import { useState } from "react";
import { useCourses } from "@/lib/hooks/use-courses";
import { useResourcesUsedReport } from "@/lib/hooks/use-admin-reports";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { ExportButtons } from "./export-buttons";
import type { ExportCell } from "@/lib/report-export";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

export function ResourcesUsedReportPanel() {
  const str = useStr();
  const { data: courses } = useCourses();
  const [courseId, setCourseId] = useState("");
  const { data: rows, isLoading } = useResourcesUsedReport(courseId || null);

  const headers = [
    str("resources_used.col_resource"), str("resources_used.col_course"), str("resources_used.col_enrolled"),
    str("resources_used.col_downloaded"), str("resources_used.col_download_pct"), str("resources_used.col_last_downloaded"),
  ];
  const exportRows: ExportCell[][] = (rows ?? []).map((r) => [
    r.resource_name, r.course_title, r.enrolled_count, r.downloaded_count, r.download_pct,
    r.last_downloaded_at ? new Date(r.last_downloaded_at).toLocaleString() : "",
  ]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-ink-faint">{str("all_reports.course_filter_label")}</span>
          <select
            value={courseId} onChange={(e) => setCourseId(e.target.value)}
            className="h-10 w-56 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("all_reports.all_courses_option")}</option>
            {courses?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {!!rows?.length && (
          <ExportButtons filename="resources-used" sheetName="Resources used" headers={headers} rows={exportRows} />
        )}
      </div>

      {isLoading && <p className="text-[12.5px] text-ink-faint">{str("all_reports.loading")}</p>}
      {rows && (
        <div className="overflow-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_resource")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_course")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_enrolled")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_downloaded")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_download_pct")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("resources_used.col_last_downloaded")}</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-ink-faint">{str("resources_used.no_rows")}</td></tr>
              )}
              {rows.map((r) => (
                <tr key={r.module_id} className="border-t border-line-soft">
                  <td className="px-3 py-2.5 text-ink">{r.resource_name}</td>
                  <td className="px-3 py-2.5 text-ink-soft">{r.course_title}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.enrolled_count}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.downloaded_count}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.download_pct === null ? "—" : `${r.download_pct}%`}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.last_downloaded_at ? new Date(r.last_downloaded_at).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
