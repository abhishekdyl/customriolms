"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAssignments, useAttemptsForAssignment, useAttempt, useGradePendingAnswers } from "@/lib/hooks/use-assessments";
import { resolveMlang } from "@/lib/mlang";
import type { AttemptStatus } from "@/lib/types";

function selectClass() {
  return "h-9 rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary";
}

const STATUS_KEY: Record<AttemptStatus, string> = {
  in_progress: "admin_assessments.attempt_status_in_progress",
  submitted: "admin_assessments.attempt_status_submitted",
  passed: "admin_assessments.attempt_status_passed",
  failed: "admin_assessments.attempt_status_failed",
  pending_evaluation: "admin_assessments.attempt_status_pending_evaluation",
  abandoned: "admin_assessments.attempt_status_abandoned",
  expired: "admin_assessments.attempt_status_expired",
};

const STATUS_COLOR: Record<AttemptStatus, string> = {
  in_progress: "bg-line-soft text-ink-soft", submitted: "bg-line-soft text-ink-soft",
  passed: "bg-success-soft text-success", failed: "bg-danger-soft text-danger",
  pending_evaluation: "bg-amber-soft text-amber", abandoned: "bg-line-soft text-ink-faint",
  expired: "bg-line-soft text-ink-faint",
};

/** One answer's submitted file — "Open" (inline, new tab) and
 * "Download" (Content-Disposition: attachment, see storage_service.
 * presigned_get_url's own force_download docstring) side by side.
 * Shown unconditionally whenever file_key is set — grading status
 * never hides it, so admin can still open/download what was submitted
 * after marks have already been given. */
function AttemptFileLinks({
  fileKey, fileUrl, fileDownloadUrl, str,
}: {
  fileKey: string; fileUrl: string | null; fileDownloadUrl: string | null;
  str: (key: string) => string;
}) {
  if (!fileUrl && !fileDownloadUrl) return <p className="text-[11px] text-ink-faint">{fileKey}</p>;
  return (
    <div className="flex items-center gap-3">
      {fileUrl && (
        <a href={fileUrl} target="_blank" rel="noreferrer" className="text-[11px] text-primary underline">
          {str("admin_assessments.view_submitted_file")}
        </a>
      )}
      {fileDownloadUrl && (
        <a href={fileDownloadUrl} className="text-[11px] text-primary underline">
          {str("admin_assessments.download_submitted_file")}
        </a>
      )}
    </div>
  );
}

/** One attempt's full submission, for the admin's Attempts & Submissions
 * screen — every answer (not just the still-pending ones), always
 * reachable via each row's own View/Grade button regardless of the
 * attempt's status. An answer still needing manual review
 * (needs_manual_review — FILE_UPLOAD today, see AssessmentAttemptAnswer's
 * own docstring) gets grading controls inline; every other answer
 * (already graded, or auto-scored MCQ/true-false/short-answer) renders
 * read-only — including its file's Open/Download links, which stay
 * available here even once grading is done, not just while pending. */
function AttemptDialog({
  attemptId, onClose, str,
}: {
  attemptId: string; onClose: () => void; str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: attempt } = useAttempt(attemptId);
  const grade = useGradePendingAnswers();
  const [draft, setDraft] = useState<Record<string, { is_correct: boolean; awarded_points: number }>>({});

  const answers = attempt?.answers ?? [];
  const pending = answers.filter((a) => a.needs_manual_review);

  const setAnswer = (id: string, is_correct: boolean, points: number, awarded_points: number) =>
    setDraft((prev) => ({ ...prev, [id]: { is_correct, awarded_points: is_correct ? (prev[id]?.awarded_points ?? points) : 0 } }));

  const submit = () => {
    const grades = pending.map((a) => ({
      answer_id: a.id,
      is_correct: draft[a.id]?.is_correct ?? false,
      awarded_points: draft[a.id]?.awarded_points ?? 0,
    }));
    grade.mutate({ attemptId, grades }, { onSuccess: () => setDraft({}) });
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{str("admin_assessments.attempt_detail_heading")}</DialogTitle></DialogHeader>
        <div className="flex max-h-[70vh] flex-col gap-3 overflow-auto p-6">
          {answers.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 rounded-lg border border-line p-3">
              {/* Resolved to English by default, same override as the
                  Question Analysis report — an admin reviewing a
                  submission shouldn't see the raw {mlang xx}...{mlang}
                  source, just the readable question. */}
              <p className="text-xs font-medium text-ink">{a.question_text ? resolveMlang(a.question_text, "en") ?? a.question_text : "—"}</p>
              {a.selected_option_id && (() => {
                const optText = a.options.find((o) => o.id === a.selected_option_id)?.text ?? a.selected_option_id;
                return <p className="text-[11px] text-ink-soft">{resolveMlang(optText, "en") ?? optText}</p>;
              })()}
              {a.text_answer && <p className="text-[11px] text-ink-soft">{a.text_answer}</p>}
              {a.file_key && (
                <AttemptFileLinks fileKey={a.file_key} fileUrl={a.file_url} fileDownloadUrl={a.file_download_url} str={str} />
              )}

              {a.needs_manual_review ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button" size="sm" variant={draft[a.id]?.is_correct ? "default" : "secondary"}
                    onClick={() => setAnswer(a.id, true, a.points, a.points)}
                  >
                    {str("admin_assessments.mark_correct")}
                  </Button>
                  <Button
                    type="button" size="sm" variant={draft[a.id] && !draft[a.id].is_correct ? "destructive" : "secondary"}
                    onClick={() => setAnswer(a.id, false, a.points, 0)}
                  >
                    {str("admin_assessments.mark_incorrect")}
                  </Button>
                  <input
                    type="number" min={0} max={a.points}
                    value={draft[a.id]?.awarded_points ?? ""}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [a.id]: { is_correct: prev[a.id]?.is_correct ?? false, awarded_points: Number(e.target.value) || 0 } }))}
                    placeholder={str("admin_assessments.awarded_points_label")}
                    className="h-8 w-24 rounded-md border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
                  />
                  <span className="text-[11px] text-ink-faint">/ {a.points}</span>
                </div>
              ) : (
                a.awarded_points !== null && (
                  <p className={`text-[11px] font-medium ${a.is_correct ? "text-success" : "text-danger"}`}>
                    {str("admin_assessments.awarded_points_label")}: {a.awarded_points} / {a.points}
                  </p>
                )
              )}
            </div>
          ))}
          {grade.isError && <p className="text-xs text-danger">{str("admin_assessments.grade_error")}</p>}
          {pending.length > 0 && (
            <Button type="button" onClick={submit} disabled={grade.isPending}>
              {grade.isPending ? str("admin_assessments.saving_grades") : str("admin_assessments.save_grades")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AttemptsPanel({
  assessmentId, str,
}: {
  assessmentId: string; str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: assignments } = useAssignments(assessmentId);
  const [assignmentId, setAssignmentId] = useState<string>("");
  const { data: attempts, isLoading } = useAttemptsForAssignment(assignmentId || null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-medium text-ink">{str("admin_assessments.attempts_heading")}</h3>
      <div>
        <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.select_assignment_label")}</p>
        <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className={selectClass()}>
          <option value="">{str("admin_assessments.target_pick_placeholder")}</option>
          {assignments?.map((a) => (
            <option key={a.id} value={a.id}>{a.id.slice(0, 8)} — {a.status} ({a.eligible_user_count})</option>
          ))}
        </select>
      </div>

      {!assignmentId && <p className="text-xs text-ink-faint">{str("admin_assessments.no_assignment_selected")}</p>}
      {assignmentId && isLoading && <p className="text-xs text-ink-faint">{str("assessments.loading")}</p>}
      {assignmentId && !isLoading && attempts?.length === 0 && <p className="text-xs text-ink-faint">{str("admin_assessments.no_attempts_yet")}</p>}

      {assignmentId && !!attempts?.length && (
        <div className="overflow-hidden rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_participant")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_username")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_email")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_attempt_number")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_status")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_score")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_started")}</th>
                <th className="px-3 py-2 font-medium">{str("admin_assessments.col_submitted")}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id} className="border-t border-line-soft">
                  <td className="px-3 py-2.5 font-medium text-ink">{a.user_name}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.username ?? "—"}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.user_email ?? "—"}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.attempt_number}</td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_COLOR[a.status]}`}>{str(STATUS_KEY[a.status])}</span>
                  </td>
                  <td className="px-3 py-2.5 text-ink">{a.score_percent !== null ? `${a.score_percent}%` : "—"}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{new Date(a.started_at).toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-ink-faint">{a.submitted_at ? new Date(a.submitted_at).toLocaleString() : "—"}</td>
                  <td className="px-3 py-2.5 text-right">
                    {a.status !== "in_progress" && (
                      <Button size="sm" variant="secondary" onClick={() => setViewingId(a.id)}>
                        {a.status === "pending_evaluation" ? str("admin_assessments.grade_button") : str("admin_assessments.view_attempt")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewingId && <AttemptDialog attemptId={viewingId} onClose={() => setViewingId(null)} str={str} />}
    </div>
  );
}
