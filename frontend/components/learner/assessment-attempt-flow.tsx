"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useMyAssignments, useEligibility, useStartOrResumeAttempt, useAutosaveAttempt, useSubmitAttempt, useAttempt,
} from "@/lib/hooks/use-assessments";
import type { Attempt, AttemptAnswerAutosaveInput } from "@/lib/types";

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** The whole attempt lifecycle for ONE assignment, in one component —
 * eligibility check → instructions → start/resume → question screen
 * (timer/autosave/navigation) → submit → result. Used both by the
 * standalone /learn/assessments/[assignmentId] route and (same props,
 * same component) wherever a course-embedded "take this now" link
 * needs it — the doc's own "same interface used both places" rule, so
 * there's exactly one place this flow is implemented. */
export function AssessmentAttemptFlow({
  assignmentId, backHref, str,
}: {
  assignmentId: string;
  backHref: string;
  str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const router = useRouter();
  const { data: myAssignments } = useMyAssignments();
  const mine = myAssignments?.find((a) => a.assignment_id === assignmentId);
  const { data: eligibility, isLoading: eligLoading } = useEligibility(assignmentId);
  const startMutation = useStartOrResumeAttempt();
  const autosave = useAutosaveAttempt();
  const submit = useSubmitAttempt();

  const finalizedAttemptId = mine && mine.my_latest_attempt_status && mine.my_latest_attempt_status !== "in_progress" ? mine.my_latest_attempt_id : null;
  const { data: finalizedAttempt } = useAttempt(finalizedAttemptId);

  const [liveAttempt, setLiveAttempt] = useState<Attempt | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, { selected_option_id: string | null; text_answer: string | null }>>({});
  const [now, setNow] = useState(() => Date.now());
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedOnTimeout = useRef(false);

  // Resuming an already-in-progress attempt — start_or_resume is the
  // one endpoint that both creates AND resumes, so this fires once on
  // mount whenever the learner lands here with status in_progress (or
  // no attempt at all yet, once they click Start below).
  useEffect(() => {
    if (mine?.my_latest_attempt_status === "in_progress" && !liveAttempt && !startMutation.isPending) {
      startMutation.mutate(assignmentId, { onSuccess: (a) => setLiveAttempt(a) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.my_latest_attempt_status]);

  useEffect(() => {
    if (liveAttempt) {
      setAnswers(Object.fromEntries(liveAttempt.answers.map((a) => [a.id, { selected_option_id: a.selected_option_id, text_answer: a.text_answer }])));
    }
  }, [liveAttempt?.id]);

  useEffect(() => {
    if (!liveAttempt || liveAttempt.status !== "in_progress") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [liveAttempt?.id, liveAttempt?.status]);

  const deadline = liveAttempt && mine?.duration_minutes
    ? new Date(liveAttempt.started_at).getTime() + mine.duration_minutes * 60000
    : null;
  const msLeft = deadline ? deadline - now : null;

  const doSubmit = () => {
    if (!liveAttempt) return;
    submit.mutate(liveAttempt.id, { onSuccess: (a) => setLiveAttempt(a) });
  };

  useEffect(() => {
    if (msLeft !== null && msLeft <= 0 && !submittedOnTimeout.current && liveAttempt?.status === "in_progress") {
      submittedOnTimeout.current = true;
      doSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msLeft !== null && msLeft <= 0]);

  const queueAutosave = (nextAnswers: typeof answers) => {
    if (!liveAttempt) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      const payload: AttemptAnswerAutosaveInput[] = liveAttempt.answers
        .filter((a) => a.question_id)
        .map((a) => ({
          question_id: a.question_id as string,
          selected_option_id: nextAnswers[a.id]?.selected_option_id ?? null,
          text_answer: nextAnswers[a.id]?.text_answer ?? null,
          file_key: null,
        }));
      autosave.mutate({ attemptId: liveAttempt.id, answers: payload });
    }, 1200);
  };

  const setAnswer = (answerId: string, value: { selected_option_id: string | null; text_answer: string | null }) => {
    setAnswers((prev) => {
      const next = { ...prev, [answerId]: value };
      queueAutosave(next);
      return next;
    });
  };

  // ---------- Result screen (finalized attempt — passed/failed/
  // pending_evaluation/abandoned/expired, or just-submitted liveAttempt) ----------
  const resultAttempt = liveAttempt && liveAttempt.status !== "in_progress" ? liveAttempt : finalizedAttempt ?? null;
  if (resultAttempt) {
    const key = ({
      passed: "learner_assessments.result_passed", failed: "learner_assessments.result_failed",
      pending_evaluation: "learner_assessments.result_pending", abandoned: "learner_assessments.result_abandoned",
      expired: "learner_assessments.result_expired",
    } as Partial<Record<typeof resultAttempt.status, string>>)[resultAttempt.status] ?? resultAttempt.status;
    return (
      <div className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-6 pt-3 md:px-8 md:pt-6">
        <button onClick={() => router.push(backHref)} className="mb-4 text-xs text-ink-soft hover:text-ink">{str("learner_assessments.back_to_my_assessments")}</button>
        <div className="rounded-xl border border-line bg-surface p-6 text-center">
          <h2 className="mb-2 font-head text-lg text-ink">{str("learner_assessments.result_heading")}</h2>
          {resultAttempt.score_percent !== null && (
            <p className="mb-2 text-3xl font-bold text-ink">{resultAttempt.score_percent}%</p>
          )}
          <p className={resultAttempt.status === "passed" ? "text-success" : resultAttempt.status === "failed" ? "text-danger" : "text-ink-faint"}>
            {str(key)}
          </p>
        </div>
        {mine && resultAttempt.answers.some((a) => a.correct_option_id !== undefined && a.correct_option_id !== null) && (
          <div className="mt-4 flex flex-col gap-3">
            {resultAttempt.answers.map((a) => (
              <div key={a.id} className="rounded-lg border border-line p-3 text-xs">
                <p className="mb-1 font-medium text-ink">{a.question_text}</p>
                <p className="text-ink-soft">{str("learner_assessments.your_score_label")}: {a.awarded_points ?? 0} / {a.points}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------- Question-taking screen ----------
  if (liveAttempt && liveAttempt.status === "in_progress") {
    const q = liveAttempt.answers[index];
    return (
      <div className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-6 pt-3 md:px-8 md:pt-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs text-ink-faint">{str("learner_assessments.question_nav_label", { current: index + 1, total: liveAttempt.answers.length })}</span>
          {msLeft !== null && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
              <Clock className="h-3.5 w-3.5" /> {fmtClock(msLeft)}
            </span>
          )}
        </div>

        {q && (
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="mb-4 text-sm font-medium text-ink">{q.question_text}</p>

            {(q.question_type === "mcq" || q.question_type === "true_false") && (
              <div className="flex flex-col gap-2">
                {q.options.map((opt) => (
                  <button
                    key={opt.id} type="button"
                    onClick={() => setAnswer(q.id, { selected_option_id: opt.id, text_answer: null })}
                    className="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs hover:bg-line-soft"
                  >
                    {answers[q.id]?.selected_option_id === opt.id ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-ink-faint" />}
                    {opt.text}
                  </button>
                ))}
              </div>
            )}

            {(q.question_type === "short_answer" || q.question_type === "file_upload") && (
              <textarea
                value={answers[q.id]?.text_answer ?? ""}
                onChange={(e) => setAnswer(q.id, { selected_option_id: null, text_answer: e.target.value })}
                placeholder={q.question_type === "file_upload" ? str("learner_assessments.file_upload_placeholder") : undefined}
                rows={4}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs outline-none focus-visible:border-primary"
              />
            )}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <Button type="button" variant="secondary" size="sm" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
            {str("learner_assessments.prev_question")}
          </Button>
          {autosave.isPending && <span className="text-[11px] text-ink-faint">{str("learner_assessments.autosaving")}</span>}
          {index < liveAttempt.answers.length - 1 ? (
            <Button type="button" size="sm" onClick={() => setIndex((i) => i + 1)}>{str("learner_assessments.next_question")}</Button>
          ) : (
            <Button
              type="button" size="sm"
              onClick={() => { if (confirm(str("learner_assessments.submit_confirm"))) doSubmit(); }}
              disabled={submit.isPending}
            >
              {submit.isPending ? str("learner_assessments.submitting") : str("learner_assessments.submit_button")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ---------- Instructions / eligibility screen ----------
  return (
    <div className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-6 pt-3 md:px-8 md:pt-6">
      <button onClick={() => router.push(backHref)} className="mb-4 text-xs text-ink-soft hover:text-ink">{str("learner_assessments.back_to_my_assessments")}</button>
      {(eligLoading || !mine) && (
        <p className="flex items-center gap-2 text-sm text-ink-faint"><Loader2 className="h-4 w-4 animate-spin" /> {str("learner_assessments.loading")}</p>
      )}
      {!eligLoading && mine && eligibility && !eligibility.eligible && (
        <div className="rounded-xl border border-line bg-surface p-6 text-center">
          <h2 className="mb-2 font-head text-base text-ink">{str("learner_assessments.not_eligible_heading")}</h2>
          <p className="text-xs text-ink-faint">{eligibility.reason}</p>
        </div>
      )}
      {!eligLoading && mine && eligibility?.eligible && (
        <div className="rounded-xl border border-line bg-surface p-6">
          <h1 className="mb-1 font-head text-lg text-ink">{mine.assessment_name}</h1>
          <p className="mb-4 text-xs text-ink-faint">
            {mine.total_marks} marks · {str("admin_assessments.passing_marks_label")}: {mine.passing_marks} ·{" "}
            {mine.duration_minutes ? `${mine.duration_minutes} min` : str("learner_assessments.untimed")}
          </p>
          <h2 className="mb-1 text-xs font-medium text-ink">{str("learner_assessments.instructions_heading")}</h2>
          <p className="mb-5 text-xs text-ink-soft">{str("learner_assessments.instructions_default")}</p>
          {startMutation.isError && <p className="mb-3 text-xs text-danger">{str("admin_assessments.update_error")}</p>}
          <Button
            type="button" onClick={() => startMutation.mutate(assignmentId, { onSuccess: (a) => setLiveAttempt(a) })}
            disabled={startMutation.isPending}
          >
            {startMutation.isPending ? str("learner_assessments.starting") : str("learner_assessments.start_attempt_button")}
          </Button>
        </div>
      )}
    </div>
  );
}
