"use client";
import { useState } from "react";
import { useCourses } from "@/lib/hooks/use-courses";
import { useTeams } from "@/lib/hooks/use-teams";
import { useCourseGroupsAdmin } from "@/lib/hooks/use-course-groups-admin";
import { useCourseProgressReport } from "@/lib/hooks/use-admin-reports";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { ExportButtons } from "./export-buttons";
import type { ExportCell } from "@/lib/report-export";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

const STATUS_KEY: Record<string, string> = {
  not_started: "course_progress.status_not_started",
  in_progress: "course_progress.status_in_progress",
  completed: "course_progress.status_completed",
};

export function CourseProgressReportPanel() {
  const str = useStr();
  const { data: courses } = useCourses();
  const { data: teams } = useTeams();
  const { data: groups } = useCourseGroupsAdmin();
  const [courseId, setCourseId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [groupId, setGroupId] = useState("");
  const { data: report, isLoading } = useCourseProgressReport(courseId || null, teamId || null, groupId || null);

  const headers = report
    ? [str("course_progress.col_learner"), "Email", str("course_progress.col_status"), ...report.modules.map((m) => m.title), str("course_progress.col_avg_score")]
    : [];
  const rows: ExportCell[][] = report
    ? report.rows.map((r) => [
        r.name, r.email, str(STATUS_KEY[r.status]),
        ...report.modules.map((m) => (r.module_complete[m.id] ? "✓" : "")),
        r.avg_score,
      ])
    : [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-ink-faint">{str("all_reports.course_filter_label")}</span>
          <select
            value={courseId} onChange={(e) => setCourseId(e.target.value)}
            className="h-10 w-56 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("all_reports.course_filter_placeholder")}</option>
            {courses?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-ink-faint">{str("all_reports.team_filter_label")}</span>
          <select
            value={teamId} onChange={(e) => setTeamId(e.target.value)}
            className="h-10 w-44 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("all_reports.all_teams_option")}</option>
            {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-ink-faint">{str("all_reports.group_filter_label")}</span>
          <select
            value={groupId} onChange={(e) => setGroupId(e.target.value)}
            className="h-10 w-44 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("all_reports.all_groups_option")}</option>
            {groups?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        {rows.length > 0 && (
          <ExportButtons filename="course-progress" sheetName="Course progress" headers={headers} rows={rows} />
        )}
      </div>

      {!courseId && <p className="text-[12.5px] text-ink-faint">{str("all_reports.select_course_prompt")}</p>}
      {courseId && isLoading && <p className="text-[12.5px] text-ink-faint">{str("all_reports.loading")}</p>}
      {courseId && report && (
        <div className="overflow-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("course_progress.col_learner")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("course_progress.col_status")}</th>
                {report.modules.map((m) => (
                  <th key={m.id} className="whitespace-nowrap px-3 py-2 font-medium">{m.title}</th>
                ))}
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("course_progress.col_avg_score")}</th>
              </tr>
            </thead>
            <tbody>
              {!report.rows.length && (
                <tr><td colSpan={3 + report.modules.length} className="px-3 py-6 text-center text-ink-faint">{str("course_progress.no_rows")}</td></tr>
              )}
              {report.rows.map((r) => (
                <tr key={r.user_id} className="border-t border-line-soft">
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink">
                    {r.name}
                    <div className="text-[11px] text-ink-faint">{r.email}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{str(STATUS_KEY[r.status])}</td>
                  {report.modules.map((m) => (
                    <td key={m.id} className="px-3 py-2.5 text-center text-ink-soft">{r.module_complete[m.id] ? "✓" : "—"}</td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.avg_score === null ? "—" : `${r.avg_score}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
