"use client";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Check, X, Plus } from "lucide-react";
import { useAttemptOverrides, useQuizAttempts, useSetAttemptOverride } from "@/lib/hooks/use-courses";
import type { QuizAttempt, QuizAttemptAnswer } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

/** The per-question right/wrong breakdown of one attempt — what the
 * learner answered vs. the correct answer, for every question on that
 * submission. Shared between the flat attempt list below and the
 * per-cell popup on ModuleProgressMatrix, so both read grading the same
 * way from the same snapshot data. */
export function AttemptAnswers({ answers, str: strProp }: { answers: QuizAttemptAnswer[]; str?: ReturnType<typeof useStr> }) {
  const strLocal = useStr();
  const str = strProp ?? strLocal;
  return (
    <div className="flex flex-col gap-2">
      {answers.map((a, i) => (
        <div key={a.question_id} className="rounded-md bg-surface border border-line-soft p-2.5">
          <div className="flex items-start gap-2">
            {a.correct ? (
              <Check className="h-3.5 w-3.5 text-success shrink-0 mt-0.5" />
            ) : (
              <X className="h-3.5 w-3.5 text-danger shrink-0 mt-0.5" />
            )}
            <p className="text-[12.5px] text-ink">
              {i + 1}. {a.question_text ?? "(image question)"}
              {a.points !== null && <span className="ml-1 text-[10.5px] text-ink-faint">({a.points} {str("course.quiz_grading_marks_suffix")})</span>}
            </p>
          </div>
          <div className="ml-5 mt-1 flex flex-col gap-0.5">
            <p className="text-[11.5px] text-ink-faint">
              {str("course.quiz_grading_answered_label")} <span className={a.correct ? "text-ink" : "text-danger"}>{a.picked_option_text ?? a.picked_text ?? str("course.quiz_grading_no_answer")}</span>
            </p>
            {!a.correct && (
              <p className="text-[11.5px] text-ink-faint">
                {str("course.quiz_grading_correct_answer_label")} <span className="text-success">{a.correct_option_text ?? a.accepted_answers.join(" / ") ?? "—"}</span>
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function AttemptRow({
  attempt, courseId, extraAttempts,
}: { attempt: QuizAttempt; courseId: string; extraAttempts: number }) {
  const [open, setOpen] = useState(false);
  const setOverride = useSetAttemptOverride(courseId);
  const str = useStr();

  return (
    <div className="border-b border-line-soft last:border-0">
      <div className="flex w-full items-center justify-between gap-3 py-2.5">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {open ? <ChevronDown className="h-3.5 w-3.5 text-ink-faint shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-ink-faint shrink-0" />}
          <div className="min-w-0">
            <p className="truncate text-sm text-ink">{attempt.user_name}</p>
            <p className="truncate text-[11px] text-ink-faint">
              {attempt.module_title} · {new Date(attempt.created_at).toLocaleString()}
            </p>
          </div>
        </button>
        <div className="flex flex-shrink-0 items-center gap-2">
          <span className="text-xs text-ink-soft">
            {attempt.score}%{attempt.total_points !== null && ` · ${str("course.quiz_grading_marks_summary", { earned: attempt.earned_points ?? 0, total: attempt.total_points })}`}
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10.5px]",
              attempt.passed ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
            )}
          >
            {attempt.passed ? str("course.quiz_grading_passed") : str("course.quiz_grading_failed")}
          </span>
          {/* Grants THIS learner one more attempt on THIS module, on top
           * of whatever its retake_limit already allows everyone else —
           * see ModuleAttemptOverride on the backend. The badge (when
           * extraAttempts > 0) shows what's currently granted; clicking
           * "Reset" clears it back to the module's own default. */}
          {extraAttempts > 0 && (
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] text-primary" title={str("course.quiz_grading_extra_tooltip")}>
              {str("course.quiz_grading_extra_badge", { count: extraAttempts })}
            </span>
          )}
          <button
            type="button"
            title={str("course.quiz_grading_grant_tooltip")}
            onClick={() => setOverride.mutate({ moduleId: attempt.module_id, userId: attempt.user_id, extraAttempts: extraAttempts + 1 })}
            disabled={setOverride.isPending}
            className="flex items-center gap-0.5 rounded-md border border-line px-1.5 py-0.5 text-[10.5px] text-ink-soft disabled:opacity-50"
          >
            <Plus className="h-3 w-3" /> {str("course.quiz_grading_grant_button")}
          </button>
          {extraAttempts > 0 && (
            <button
              type="button"
              title={str("course.quiz_grading_revoke_tooltip")}
              onClick={() => setOverride.mutate({ moduleId: attempt.module_id, userId: attempt.user_id, extraAttempts: 0 })}
              disabled={setOverride.isPending}
              className="text-[10.5px] text-ink-faint underline disabled:opacity-50"
            >
              {str("course.reset_button")}
            </button>
          )}
        </div>
      </div>
      {open && <div className="mb-3">{<AttemptAnswers answers={attempt.answers} str={str} />}</div>}
    </div>
  );
}

/** Every quiz/in-video-question submission on this course, pass or fail,
 * with a per-question breakdown of exactly what each learner answered —
 * the Moodle-style "quiz submissions" review an Org Admin / Team Lead
 * needs, since a learner's own pass/fail screen doesn't show this to
 * anyone else. Covers QUIZ modules and WATCH modules' in-video questions
 * alike (both write a QuizAttempt row — see learn_service.py). The
 * module filter below is what makes this "course ke mode wise question
 * ke grade" instead of one long mixed list. */
export function QuizAttemptsSection({ courseId }: { courseId: string }) {
  const heading = useUIString("course.quiz_grading_heading");
  const str = useStr();
  const { data: attempts, isLoading } = useQuizAttempts(courseId);
  const { data: overrides } = useAttemptOverrides(courseId);
  const [moduleFilter, setModuleFilter] = useState<string>("all");

  const overrideFor = (moduleId: string, userId: string) =>
    overrides?.find((o) => o.module_id === moduleId && o.user_id === userId)?.extra_attempts ?? 0;

  // Module titles present in the data, in first-seen (= newest-attempt)
  // order — good enough for a short dropdown without a separate modules
  // fetch just for this.
  const moduleOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const a of attempts ?? []) seen.set(a.module_id, a.module_title);
    return Array.from(seen.entries());
  }, [attempts]);

  const filtered = useMemo(
    () => (moduleFilter === "all" ? attempts ?? [] : (attempts ?? []).filter((a) => a.module_id === moduleFilter)),
    [attempts, moduleFilter],
  );

  return (
    <div className="mb-6 rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-ink-faint">
          {heading} {attempts ? str("course.quiz_grading_count", { shown: filtered.length, of_total: moduleFilter === "all" ? "" : str("course.quiz_grading_of_total", { total: attempts.length }) }) : ""}
        </p>
        {moduleOptions.length > 1 && (
          <select
            value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}
            className="h-7 rounded-md border border-line px-1.5 text-[11px]"
          >
            <option value="all">{str("course.quiz_grading_all_modules_option")}</option>
            {moduleOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        )}
      </div>
      {isLoading && <p className="text-xs text-ink-faint">{str("common.loading")}</p>}
      {!isLoading && (attempts?.length ?? 0) === 0 && (
        <p className="text-xs text-ink-faint">{str("course.quiz_grading_none_yet")}</p>
      )}
      {!isLoading && (attempts?.length ?? 0) > 0 && filtered.length === 0 && (
        <p className="text-xs text-ink-faint">{str("course.quiz_grading_no_submissions")}</p>
      )}
      {filtered.length > 0 && (
        <div className="flex flex-col">
          {filtered.map((a) => (
            <AttemptRow key={a.id} attempt={a} courseId={courseId} extraAttempts={overrideFor(a.module_id, a.user_id)} />
          ))}
        </div>
      )}
    </div>
  );
}
