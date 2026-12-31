"use client";
import { use } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import {
  useAssessments, usePublishAssessment, useArchiveAssessment, useDeleteAssessment,
} from "@/lib/hooks/use-assessments";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { AssessmentStatus } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const STATUS_COLOR: Record<AssessmentStatus, string> = {
  draft: "bg-line-soft text-ink-soft", published: "bg-success-soft text-success", archived: "bg-line-soft text-ink-faint",
};
const STATUS_KEY: Record<AssessmentStatus, string> = {
  draft: "assessments.status_draft", published: "assessments.status_published", archived: "assessments.status_archived",
};

/** All Assessments — Phase 4 admin UI's list page for the Independent
 * Assessment Management System. "New Assessment" navigates to its own
 * real page (assessments/add/page.tsx) — a proper page, not a popup,
 * per the org admin's own request — while that page still isn't a nav
 * tab (LEARNING_MANAGEMENT_TABS only lists this one "Assessments"
 * entry): same drill-down relationship a Course's own "Add Course"
 * page has to the Courses list, not a second top-level tab. A
 * published row's own Assignments/Attempts/Reports live on their
 * drill-down detail page too (assessments/[id].tsx). */
export default function AssessmentsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const router = useRouter();
  const { data: assessments, isLoading, isError } = useAssessments();
  const publish = usePublishAssessment();
  const archive = useArchiveAssessment();
  const del = useDeleteAssessment();
  const str = useStr();
  const pageTitle = useUIString("nav.assessments");

  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />

      <div className="mb-4 flex items-start justify-between gap-3">
        <p className="max-w-[640px] text-[11.5px] text-ink-faint">{str("assessments.page_description")}</p>
        <Button size="sm" onClick={() => router.push(`/${orgSlug}/assessments/add`)} className="shrink-0">
          <Plus className="h-3.5 w-3.5" /> {str("assessments.new_button")}
        </Button>
      </div>

      {isLoading && <p className="text-sm text-ink-faint">{str("assessments.loading")}</p>}
      {isError && <p className="text-sm text-danger">{str("assessments.load_error")}</p>}

      {!isLoading && assessments?.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center">
          <ClipboardList className="h-6 w-6 text-ink-faint" />
          <p className="max-w-sm text-sm text-ink-faint">{str("assessments.empty")}</p>
        </div>
      )}

      {!!assessments?.length && (
        <div className="overflow-hidden rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="px-3 py-2 font-medium">{str("assessments.col_name")}</th>
                <th className="px-3 py-2 font-medium">{str("assessments.col_status")}</th>
                <th className="px-3 py-2 font-medium">{str("assessments.col_marks")}</th>
                <th className="px-3 py-2 font-medium">{str("assessments.col_questions")}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {assessments.map((a) => (
                <tr key={a.id} className="border-t border-line-soft">
                  <td className="px-3 py-2.5 font-medium text-ink">
                    <button onClick={() => router.push(`/${orgSlug}/assessments/${a.id}`)} className="hover:underline">{a.name}</button>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_COLOR[a.status]}`}>{str(STATUS_KEY[a.status])}</span>
                  </td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.passing_marks} / {a.total_marks}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.question_count}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => router.push(`/${orgSlug}/assessments/${a.id}`)}>
                        {str("assessments.action_edit")}
                      </Button>
                      {a.status === "draft" && (
                        <Button size="sm" variant="secondary" onClick={() => publish.mutate(a.id)} disabled={publish.isPending}>
                          {str("assessments.action_publish")}
                        </Button>
                      )}
                      {a.status !== "archived" && (
                        <Button size="sm" variant="ghost" onClick={() => archive.mutate(a.id)} disabled={archive.isPending}>
                          {str("assessments.action_archive")}
                        </Button>
                      )}
                      <Button
                        size="sm" variant="ghost"
                        onClick={() => { if (confirm(str("assessments.delete_confirm"))) del.mutate(a.id); }}
                      >
                        {str("assessments.action_delete")}
                      </Button>
                    </div>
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
