"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAssessment, useAssignments, useAttemptsForAssignment, useAttemptAnswersBatch } from "@/lib/hooks/use-assessments";
import { exportRowsAsCsv } from "@/lib/report-export";
import { resolveMlang } from "@/lib/mlang";
import type { AttemptStatus } from "@/lib/types";

/** mm:ss (or h:mm:ss past an hour) between two ISO timestamps — the
 * Participant Report's own "Time Spent" column. null when either side
 * is missing (an attempt that was never actually submitted, e.g. still
 * in_progress at read time). */
function timeSpentLabel(startedAt: string, submittedAt: string | null): string | null {
  if (!submittedAt) return null;
  const ms = new Date(submittedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function selectClass() {
  return "h-9 rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary";
}

/** Question Analysis's own "Progress" column — a filled bar for how
 * well learners are doing on that one question, read directly off its
 * own correct %: a question almost everyone gets right reads as ~100%
 * full (green), one most people miss reads as low/red, and anything
 * in between sits at its own correct % in amber. This is literally the
 * same number as the "Correct %" column next to it — not a separate
 * average — just given a bar so a skim of the whole table shows which
 * questions are weak at a glance, instead of reading every percentage. */
function QuestionProgressBar({ correctPct }: { correctPct: number }) {
  const color = correctPct >= 70 ? "bg-success" : correctPct >= 40 ? "bg-amber" : "bg-danger";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line-soft">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${correctPct}%` }} />
      </div>
      <span className="text-ink-faint">{correctPct}%</span>
    </div>
  );
}

const FINALIZED: AttemptStatus[] = ["passed", "failed", "pending_evaluation"];

type ReportTab = "summary" | "participant" | "question";

/** The doc's own 5th phase — Assessment Summary/Participant Report/
 * Attempt Report/Question Analysis, independent per assignment (same
 * rule as the Attempts & Submissions tab right next to this one —
 * that tab already covers "Attempt Report" row-for-row, so it isn't
 * repeated here). Everything here is computed client-side from data
 * already fetched for that tab (no new report endpoint for Summary/
 * Participant; Question Analysis fans out one request per finalized
 * attempt — see useAttemptAnswersBatch's own docstring). */
export function ReportsPanel({
  assessmentId, str,
}: {
  assessmentId: string; str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: assessment } = useAssessment(assessmentId);
  const { data: assignments } = useAssignments(assessmentId);
  const [assignmentId, setAssignmentId] = useState<string>("");
  const assignment = assignments?.find((a) => a.id === assignmentId);
  const { data: attempts, isLoading } = useAttemptsForAssignment(assignmentId || null);
  const [reportTab, setReportTab] = useState<ReportTab>("summary");

  const finalizedAttempts = attempts?.filter((a) => FINALIZED.includes(a.status)) ?? [];
  const attemptIds = useMemo(() => finalizedAttempts.map((a) => a.id), [finalizedAttempts]);
  // Participant Report's own per-row question counts/time-spent need one
  // attempt's full answers (not just the AttemptSummaryOut list), same
  // fan-out this already does for Question Analysis — so it now also
  // runs for the participant tab, not only "question".
  const answerQueries = useAttemptAnswersBatch(reportTab === "question" || reportTab === "participant" ? attemptIds : []);
  const attemptDetailById = useMemo(() => {
    const m = new Map<string, (typeof answerQueries)[number]["data"]>();
    for (const q of answerQueries) if (q.data) m.set(q.data.id, q.data);
    return m;
  }, [answerQueries]);

  if (!assignmentId) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium text-ink">{str("admin_assessments.tab_reports")}</h3>
        <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className={selectClass()}>
          <option value="">{str("admin_assessments.select_assignment_label")}</option>
          {assignments?.map((a) => <option key={a.id} value={a.id}>{a.id.slice(0, 8)} — {a.status} ({a.eligible_user_count})</option>)}
        </select>
        <p className="text-xs text-ink-faint">{str("admin_assessments.no_assignment_selected")}</p>
      </div>
    );
  }

  const totalAssigned = assignment?.eligible_user_count ?? 0;
  const uniqueUsers = new Set((attempts ?? []).map((a) => a.user_id));
  const inProgress = (attempts ?? []).filter((a) => a.status === "in_progress").length;
  const submitted = (attempts ?? []).filter((a) => a.status === "submitted").length;
  const passed = (attempts ?? []).filter((a) => a.status === "passed").length;
  const failed = (attempts ?? []).filter((a) => a.status === "failed").length;
  const abandoned = (attempts ?? []).filter((a) => a.status === "abandoned" || a.status === "expired").length;
  const notStarted = Math.max(0, totalAssigned - uniqueUsers.size);
  const scored = (attempts ?? []).filter((a) => a.score_percent !== null);
  const avgScore = scored.length ? Math.round(scored.reduce((s, a) => s + (a.score_percent ?? 0), 0) / scored.length) : null;
  const passPct = finalizedAttempts.length ? Math.round((passed / finalizedAttempts.length) * 100) : null;
  const completionPct = totalAssigned > 0 ? Math.round((uniqueUsers.size / totalAssigned) * 100) : null;

  // Participant Report — one row per user. Best Score/Attempts Used/
  // Latest Status come straight from the AttemptSummaryOut list (as
  // before); Total/Attempted Questions and Time Spent read the best-
  // scoring attempt's own full answers (attemptDetailById) — a second,
  // lower-scoring attempt's counts aren't meaningful next to "Best
  // Score" from a different attempt, so every per-question column here
  // is about that SAME best attempt, not just averaged across all of them.
  const byUser = new Map<string, { name: string; best: number | null; bestAttemptId: string | null; latestStatus: AttemptStatus; used: number }>();
  for (const a of attempts ?? []) {
    const existing = byUser.get(a.user_id);
    const prevBest = existing?.best ?? -1;
    const thisScore = a.score_percent ?? -1;
    const isNewBest = thisScore > prevBest;
    byUser.set(a.user_id, {
      name: a.user_name, best: Math.max(prevBest, thisScore) < 0 ? null : Math.max(prevBest, thisScore),
      bestAttemptId: isNewBest ? a.id : existing?.bestAttemptId ?? null,
      latestStatus: existing?.latestStatus ?? a.status, // attempts arrive newest-first (see list_attempts_for_assignment's own order_by) — first one seen per user IS the latest
      used: (existing?.used ?? 0) + 1,
    });
  }
  const participantRows = [...byUser.entries()].map(([userId, row]) => {
    const detail = row.bestAttemptId ? attemptDetailById.get(row.bestAttemptId) : undefined;
    const totalQuestions = detail?.answers.length ?? null;
    const attempted = detail?.answers.filter((ans) => ans.selected_option_id !== null || (ans.text_answer ?? "").trim() !== "" || ans.file_key !== null).length ?? null;
    const correct = detail?.answers.filter((ans) => ans.is_correct === true).length ?? null;
    const timeSpent = detail ? timeSpentLabel(detail.started_at, detail.submitted_at) : null;
    return { userId, ...row, totalQuestions, attempted, correct, timeSpent };
  });
  const participantDetailLoading = reportTab === "participant" && answerQueries.some((q) => q.isLoading);

  // Question Analysis — tally correct/wrong/skipped per question_id,
  // across every finalized attempt's own frozen answer snapshot.
  const questionStats = new Map<string, { text: string; correct: number; wrong: number; skipped: number; total: number }>();
  if (reportTab === "question") {
    for (const q of answerQueries) {
      if (!q.data) continue;
      for (const ans of q.data.answers) {
        const key = ans.question_id ?? ans.id;
        // Resolved to English by default — an admin report is read by
        // staff, not the learner the {mlang xx} tag was authored for, and
        // showing the full raw multi-language block (every language's
        // text concatenated) makes the table unreadable. Same resolver
        // as the learner attempt screen (lib/mlang.ts), just a fixed
        // "en" instead of a switchable language.
        const text = ans.question_text ? resolveMlang(ans.question_text, "en") ?? ans.question_text : "—";
        const row = questionStats.get(key) ?? { text, correct: 0, wrong: 0, skipped: 0, total: 0 };
        row.total += 1;
        const answered = ans.selected_option_id !== null || (ans.text_answer ?? "").trim() !== "" || ans.file_key !== null;
        if (!answered) row.skipped += 1;
        else if (ans.is_correct) row.correct += 1;
        else if (ans.is_correct === false) row.wrong += 1;
        questionStats.set(key, row);
      }
    }
  }
  const questionRows = [...questionStats.values()];
  const answersLoading = reportTab === "question" && answerQueries.some((q) => q.isLoading);

  const exportSummary = () => exportRowsAsCsv(
    "assessment-summary",
    [str("assessments.col_name"), str("admin_assessments.summary_total_assigned"), str("admin_assessments.summary_not_started"), str("admin_assessments.summary_in_progress"), str("admin_assessments.summary_submitted"), str("admin_assessments.summary_passed"), str("admin_assessments.summary_failed"), str("admin_assessments.summary_abandoned"), str("admin_assessments.summary_avg_score"), str("admin_assessments.summary_pass_pct"), str("admin_assessments.summary_completion_pct")],
    [[assignmentId, totalAssigned, notStarted, inProgress, submitted, passed, failed, abandoned, avgScore, passPct, completionPct]],
  );
  const showDuration = assessment?.duration_minutes != null;
  const participantHeaders = [
    str("admin_assessments.col_participant"), str("admin_assessments.col_total_questions"),
    str("admin_assessments.col_attempted_questions"), str("admin_assessments.col_correct"),
    str("admin_assessments.col_best_score"), str("admin_assessments.col_latest_status"),
    str("admin_assessments.col_attempts_used"), str("admin_assessments.col_time_spent"),
    ...(showDuration ? [str("admin_assessments.col_duration")] : []),
  ];
  const participantRowValues = (r: (typeof participantRows)[number]) => [
    r.name, r.totalQuestions ?? "—", r.attempted ?? "—", r.correct ?? "—",
    r.best !== null ? `${r.best}%` : "—", r.latestStatus, r.used, r.timeSpent ?? "—",
    ...(showDuration ? [assessment?.duration_minutes != null ? `${assessment.duration_minutes} min` : "—"] : []),
  ];
  const exportParticipant = () => exportRowsAsCsv(
    "assessment-participants", participantHeaders, participantRows.map(participantRowValues),
  );
  const exportQuestions = () => exportRowsAsCsv(
    "assessment-question-analysis",
    [str("admin_assessments.question_analysis_col_question"), str("admin_assessments.question_analysis_col_correct_pct"), str("admin_assessments.question_analysis_col_wrong_pct"), str("admin_assessments.question_analysis_col_skip_pct"), str("admin_assessments.question_analysis_col_progress")],
    questionRows.map((r) => {
      const correctPct = Math.round((r.correct / r.total) * 100);
      return [r.text, correctPct, Math.round((r.wrong / r.total) * 100), Math.round((r.skipped / r.total) * 100), `${correctPct}%`];
    }),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-ink">{str("admin_assessments.tab_reports")}</h3>
        <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className={selectClass()}>
          {assignments?.map((a) => <option key={a.id} value={a.id}>{a.id.slice(0, 8)} — {a.status}</option>)}
        </select>
      </div>

      <div className="flex gap-1 border-b border-line-soft">
        {(["summary", "participant", "question"] as ReportTab[]).map((t) => (
          <button
            key={t} onClick={() => setReportTab(t)}
            className={`px-3 pb-2 text-xs font-medium ${reportTab === t ? "border-b-2 border-ink text-ink" : "text-ink-faint"}`}
          >
            {str({ summary: "admin_assessments.report_tab_summary", participant: "admin_assessments.report_tab_participant", question: "admin_assessments.report_tab_question" }[t])}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-xs text-ink-faint">{str("assessments.loading")}</p>}

      {!isLoading && (attempts?.length ?? 0) === 0 && <p className="text-xs text-ink-faint">{str("admin_assessments.no_attempts_for_report")}</p>}

      {!isLoading && !!attempts?.length && reportTab === "summary" && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              [str("admin_assessments.summary_total_assigned"), totalAssigned],
              [str("admin_assessments.summary_not_started"), notStarted],
              [str("admin_assessments.summary_in_progress"), inProgress],
              [str("admin_assessments.summary_submitted"), submitted],
              [str("admin_assessments.summary_passed"), passed],
              [str("admin_assessments.summary_failed"), failed],
              [str("admin_assessments.summary_abandoned"), abandoned],
              [str("admin_assessments.summary_avg_score"), avgScore !== null ? `${avgScore}%` : "—"],
              [str("admin_assessments.summary_pass_pct"), passPct !== null ? `${passPct}%` : "—"],
              [str("admin_assessments.summary_completion_pct"), completionPct !== null ? `${completionPct}%` : "—"],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-lg border border-line bg-surface p-3">
                <p className="text-[11px] text-ink-faint">{label}</p>
                <p className="text-lg font-semibold text-ink">{value}</p>
              </div>
            ))}
          </div>
          <Button size="sm" variant="secondary" onClick={exportSummary} className="self-start">
            <Download className="h-3.5 w-3.5" /> {str("admin_assessments.export_csv")}
          </Button>
        </div>
      )}

      {!isLoading && !!attempts?.length && reportTab === "participant" && (
        <div className="flex flex-col gap-3">
          {participantDetailLoading && <p className="text-xs text-ink-faint">{str("assessments.loading")}</p>}
          <div className="overflow-hidden rounded-[10px] border border-line">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="bg-line-soft text-[11px] text-ink-faint">
                  {participantHeaders.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {participantRows.map((r) => (
                  <tr key={r.userId} className="border-t border-line-soft">
                    {participantRowValues(r).map((v, i) => (
                      <td key={i} className={`px-3 py-2.5 ${i === 0 ? "text-ink" : "text-ink-faint"}`}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button size="sm" variant="secondary" onClick={exportParticipant} className="self-start">
            <Download className="h-3.5 w-3.5" /> {str("admin_assessments.export_csv")}
          </Button>
        </div>
      )}

      {!isLoading && !!attempts?.length && reportTab === "question" && (
        <div className="flex flex-col gap-3">
          {answersLoading && <p className="text-xs text-ink-faint">{str("assessments.loading")}</p>}
          {!answersLoading && (
            <div className="overflow-hidden rounded-[10px] border border-line">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="bg-line-soft text-[11px] text-ink-faint">
                    <th className="px-3 py-2 font-medium">{str("admin_assessments.question_analysis_col_question")}</th>
                    <th className="px-3 py-2 font-medium">{str("admin_assessments.question_analysis_col_correct_pct")}</th>
                    <th className="px-3 py-2 font-medium">{str("admin_assessments.question_analysis_col_wrong_pct")}</th>
                    <th className="px-3 py-2 font-medium">{str("admin_assessments.question_analysis_col_skip_pct")}</th>
                    <th className="px-3 py-2 font-medium">{str("admin_assessments.question_analysis_col_progress")}</th>
                  </tr>
                </thead>
                <tbody>
                  {questionRows.map((r, i) => {
                    const correctPct = Math.round((r.correct / r.total) * 100);
                    return (
                      <tr key={i} className="border-t border-line-soft">
                        <td className="px-3 py-2.5 text-ink">{r.text}</td>
                        <td className="px-3 py-2.5 text-ink-faint">{correctPct}%</td>
                        <td className="px-3 py-2.5 text-ink-faint">{Math.round((r.wrong / r.total) * 100)}%</td>
                        <td className="px-3 py-2.5 text-ink-faint">{Math.round((r.skipped / r.total) * 100)}%</td>
                        <td className="px-3 py-2.5"><QuestionProgressBar correctPct={correctPct} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Button size="sm" variant="secondary" onClick={exportQuestions} disabled={answersLoading} className="self-start">
            <Download className="h-3.5 w-3.5" /> {str("admin_assessments.export_csv")}
          </Button>
        </div>
      )}
    </div>
  );
}
