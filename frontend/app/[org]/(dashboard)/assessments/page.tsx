"use client";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { AssessmentForm } from "@/components/shell/assessments/assessment-form";
import {
  useAssessments, usePublishAssessment, useArchiveAssessment, useDeleteAssessment, useCreateAssessment,
} from "@/lib/hooks/use-assessments";
import { ApiError } from "@/lib/api-client";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { AssessmentInput, AssessmentStatus } from "@/lib/types";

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

const BLANK_ASSESSMENT: AssessmentInput = {
  name: "", description: null, instructions: null, category_id: null, skill_ids: [], cert_template_id: null,
  passing_marks: 0, duration_minutes: null, max_attempts: 1, negative_marking: false, negative_marks_per_wrong: 0,
  shuffle_questions: false, result_visibility: "immediate", allow_answer_review: true, multi_attempt_rule: "highest",
  questions: [],
};

/** All Assessments — Phase 4 admin UI's list page for the Independent
 * Assessment Management System (replaces the earlier placeholder — see
 * backend Phases 1-3, already built and pushed, for the full data
 * model this reads/writes). "New Assessment" opens the builder as a
 * modal right here (no separate /assessments/add route/nav tab — the
 * whole create flow lives inside this one page, per the org admin's
 * own request) — only a published row's own Assignments/Attempts/
 * Reports still live on their drill-down detail page
 * (assessments/[id].tsx), same as a Course's own row click, not a
 * second top-level tab. */
export default function AssessmentsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const router = useRouter();
  const { data: assessments, isLoading, isError } = useAssessments();
  const publish = usePublishAssessment();
  const archive = useArchiveAssessment();
  const del = useDeleteAssessment();
  const create = useCreateAssessment();
  const str = useStr();
  const pageTitle = useUIString("nav.assessments");
  const addTitle = useUIString("nav.assessments_add");
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />

      <div className="mb-4 flex items-start justify-between gap-3">
        <p className="max-w-[640px] text-[11.5px] text-ink-faint">{str("assessments.page_description")}</p>
        <Button size="sm" onClick={() => setCreateOpen(true)} className="shrink-0">
          <Plus className="h-3.5 w-3.5" /> {str("assessments.new_button")}
        </Button>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{addTitle}</DialogTitle></DialogHeader>
          <div className="max-h-[75vh] overflow-auto p-6 pt-0">
            <AssessmentForm
              initial={BLANK_ASSESSMENT}
              assessmentId={null}
              saving={create.isPending}
              saveLabel={str("admin_assessments.create_button")}
              savingLabel={str("admin_assessments.creating")}
              error={create.isError ? (create.error instanceof ApiError ? create.error.message : str("admin_assessments.create_error")) : null}
              str={str}
              onSave={(body) => create.mutate(body, {
                onSuccess: (a) => { setCreateOpen(false); router.push(`/${orgSlug}/assessments/${a.id}`); },
              })}
            />
          </div>
        </DialogContent>
      </Dialog>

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
