"use client";
import { useState } from "react";
import { useCourses } from "@/lib/hooks/use-courses";
import { useTeams } from "@/lib/hooks/use-teams";
import { useCourseGroupsAdmin } from "@/lib/hooks/use-course-groups-admin";
import { useSkillAchievementReport } from "@/lib/hooks/use-admin-reports";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { ExportButtons } from "./export-buttons";
import type { ExportCell } from "@/lib/report-export";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

export function SkillAchievementReportPanel() {
  const str = useStr();
  const { data: courses } = useCourses();
  const { data: teams } = useTeams();
  const { data: groups } = useCourseGroupsAdmin();
  const [courseId, setCourseId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [groupId, setGroupId] = useState("");
  const { data: rows, isLoading } = useSkillAchievementReport(courseId || null, teamId || null, groupId || null);

  const headers = [
    str("skill_achievement.col_learner"), "Email", str("skill_achievement.col_course"), str("skill_achievement.col_skills_achieved"),
  ];
  const exportRows: ExportCell[][] = (rows ?? []).map((r) => [
    r.name, r.email, r.course_title, r.skill_names.join(", "),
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
        {!!rows?.length && (
          <ExportButtons filename="skill-gaps" sheetName="Skill achievement" headers={headers} rows={exportRows} />
        )}
      </div>

      {isLoading && <p className="text-[12.5px] text-ink-faint">{str("all_reports.loading")}</p>}
      {rows && (
        <div className="overflow-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("skill_achievement.col_learner")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("skill_achievement.col_course")}</th>
                <th className="px-3 py-2 font-medium">{str("skill_achievement.col_skills_achieved")}</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr><td colSpan={3} className="px-3 py-6 text-center text-ink-faint">{str("skill_achievement.no_rows")}</td></tr>
              )}
              {rows.map((r) => (
                <tr key={`${r.user_id}-${r.course_id}`} className="border-t border-line-soft">
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink">
                    {r.name}
                    <div className="text-[11px] text-ink-faint">{r.email}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.course_title}</td>
                  <td className="px-3 py-2.5 text-ink-soft">
                    {r.skill_names.length ? r.skill_names.join(", ") : <span className="text-ink-faint">{str("skill_achievement.no_skills_yet")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
