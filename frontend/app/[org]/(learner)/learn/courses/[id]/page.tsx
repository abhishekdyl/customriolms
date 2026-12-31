"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Circle, Clock, ClipboardList, HelpCircle, Languages, Loader2, Lock, Megaphone, PlayCircle,
  Sparkles, Star, XCircle,
} from "lucide-react";
import { CourseReviewsPanel } from "@/components/learner/course-rating";
import { CourseAnnouncementsPanel } from "@/components/learner/course-announcements";
import { CourseAssessmentsPanel } from "@/components/learner/course-assessments-panel";
import { Video, VideoPlayer, VideoSkin } from "@videojs/react/video";
import {
  useCheckpointScormProgress, useCheckpointWatchProgress, useCompleteModule, useLogResourceDownload, useMyCourse,
  useRetakeScormModule, useRetakeWatchModule, useSubmitQuiz,
} from "@/lib/hooks/use-my-courses";
import { MODULE_TYPE_LABEL } from "@/lib/learner-courses";
import { cn } from "@/lib/utils";
import { ScormPlayer } from "@/components/shell/courses/scorm-player";
import type { CompleteResult, LearnerModule, QuizAnswer, QuizResult } from "@/lib/types";
import { DEFAULT_LANGUAGE_CODE, languageLabel } from "@/lib/languages";
import { collectAvailableLanguages, resolveMlang } from "@/lib/mlang";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

/** Small, reusable language dropdown — shown only when a quiz/in-video
 * question set actually has more than one language to offer (see
 * collectAvailableLanguages; [] means nothing was mlang-tagged at all, so
 * there's nothing to switch between and this renders null). Purely local,
 * client-side state — switching it never refetches anything, it just
 * changes which {mlang xx} block resolveMlang reads out of each question's
 * already-loaded raw text. */
function LanguagePicker({
  value, onChange, available,
}: { value: string; onChange: (code: string) => void; available: string[] }) {
  if (available.length === 0) return null;
  return (
    <label className="flex items-center gap-1 text-[11.5px] text-ink-soft">
      <Languages size={13} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-line bg-paper px-1.5 py-1 text-[11.5px] text-ink outline-none"
      >
        {available.map((code) => (
          <option key={code} value={code}>{languageLabel(code)}</option>
        ))}
      </select>
    </label>
  );
}

// One question's working answer while it's on screen — same shape as the
// quiz panel's own Answer below, kept local to each component since they
// never share state.
type InVideoAnswer = { option_id?: string; text?: string };

/** The in-video question overlay a WatchPlayer shows when playback
 * reaches a question's trigger_time_sec — pauses the video underneath,
 * runs an optional countdown (timer_seconds), and calls onResolve once
 * with either a real answer or `null` (timed out with nothing picked —
 * a skip, never scored as wrong, see QuizAnswerIn's docstring on the
 * backend). onResolve is also how the parent resumes playback. */
function InVideoQuestionOverlay({
  question: q, lang, onResolve,
}: {
  question: LearnerModule["questions"][number]; lang: string; onResolve: (answer: InVideoAnswer | null) => void;
}) {
  const [answer, setAnswer] = useState<InVideoAnswer>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(q.timer_seconds);
  const resolvedRef = useRef(false);

  const resolve = (a: InVideoAnswer | null) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    onResolve(a);
  };

  useEffect(() => {
    if (q.timer_seconds == null) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return prev;
        if (prev <= 1) {
          clearInterval(interval);
          // Timeout: auto-submit whatever's selected, else it's a skip —
          // never scored as wrong either way (see docstring above).
          setAnswer((current) => {
            const hasPick = current.option_id || (current.text ?? "").trim();
            resolve(hasPick ? current : null);
            return current;
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

  const isShortAnswer = q.type === "short_answer";
  const canSubmit = isShortAnswer ? !!(answer.text ?? "").trim() : !!answer.option_id;

  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-ink/80 p-4">
      <div className="w-full max-w-sm rounded-lg bg-paper p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-ink-soft">Question</span>
          {timeLeft !== null && (
            <span className="flex items-center gap-1 text-[11px] font-medium text-amber">
              <Clock size={12} /> {timeLeft}s
            </span>
          )}
        </div>
        <p className="text-[13px] text-ink">{resolveMlang(q.text, lang)}</p>

        {isShortAnswer ? (
          <input
            autoFocus
            value={answer.text ?? ""}
            onChange={(e) => setAnswer({ text: e.target.value })}
            placeholder="Your answer (in English)"
            className="mt-2 w-full rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] outline-none"
          />
        ) : (
          <div className="mt-2 flex flex-col gap-1">
            {q.options.map((opt) => (
              <label key={opt.id} className="flex items-center gap-2 rounded-md py-0.5">
                <input
                  type="radio" name={`iv-${q.id}`}
                  checked={answer.option_id === opt.id}
                  onChange={() => setAnswer({ option_id: opt.id })}
                />
                <span className="text-[12.5px] text-ink-soft">{resolveMlang(opt.text, lang)}</span>
              </label>
            ))}
          </div>
        )}

        <button
          onClick={() => resolve(canSubmit ? answer : null)}
          disabled={!canSubmit}
          className="mt-3 w-full rounded-lg bg-primary py-1.5 text-[12px] font-medium text-white disabled:opacity-40"
        >
          Submit answer
        </button>
      </div>
    </div>
  );
}

const TABS = [
  { id: "content", label: "Modules", icon: BookOpen },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "quiz", label: "Quiz", icon: HelpCircle },
  // Independent Assessment Management System's own course-embedded
  // tab (doc's rule 6) — unrelated to the Quiz tab above, which is the
  // older Module-type-Quiz feature (quiz_attempt.py). Reuses
  // AssessmentCard/My Assessments' own list, filtered to this course.
  { id: "assessments", label: "Assessments", icon: ClipboardList },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "summary", label: "AI summary", icon: Sparkles },
] as const;
type TabId = (typeof TABS)[number]["id"];

// Org-admin-renameable tab labels (Language Customisation pilot — see
// lib/ui-strings.ts). Only these two tabs are pilot scope; the others
// keep their hardcoded labels for now.
const TAB_LABEL_KEYS: Partial<Record<TabId, string>> = {
  content: "learn.tab_modules",
  quiz: "learn.tab_quiz",
};

function BackLink({ label }: { label: string }) {
  const { org } = useParams<{ org: string }>();
  return (
    <Link href={`/${org}/learn/courses`} className="flex items-center gap-1.5">
      <ArrowLeft size={14} color="var(--color-ink-soft)" />
      <span className="text-[12.5px] text-ink-soft">{label}</span>
    </Link>
  );
}

/** A WATCH module's inline video — tracks the furthest point the learner
 * has actually reached (not just where the scrubber currently sits, so
 * jumping straight to the end can't fake a full watch-through) and only
 * lets "Mark complete" fire once that reaches the module's threshold.
 * The backend re-checks this anyway (learn_service.complete_module) —
 * this is just what keeps the button honestly disabled until then. */
function WatchPlayer({ module: m, courseId }: { module: LearnerModule; courseId: string }) {
  const markCompleteLabel = useUIString("learn.mark_complete_button");
  const complete = useCompleteModule(courseId);
  const checkpoint = useCheckpointWatchProgress(courseId);
  const retake = useRetakeWatchModule(courseId);
  const logDownload = useLogResourceDownload(courseId);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [watchedPct, setWatchedPct] = useState(Math.max(m.score ?? 0, m.watch_furthest_pct));

  // In-video questions (trigger_time_sec set) — ordered by when they fire.
  const inVideoQuestions = [...m.questions]
    .filter((q) => q.trigger_time_sec !== null)
    .sort((a, b) => (a.trigger_time_sec ?? 0) - (b.trigger_time_sec ?? 0));
  const [activeQuestion, setActiveQuestion] = useState<LearnerModule["questions"][number] | null>(null);
  // Language the in-video question popups render in — persistent across
  // the whole video (set once in the player bar below, not re-asked per
  // popup, see the conversation that decided this). Opens on the module's
  // own default_quiz_language if the admin set one, else "en". Purely
  // local/client-side — never sent to the server.
  const availableLanguages = collectAvailableLanguages(inVideoQuestions);
  const [lang, setLang] = useState(m.default_quiz_language || DEFAULT_LANGUAGE_CODE);
  // Seeded from the server on mount (m.watch_answered_question_ids) so a
  // reload / new tab / fresh login never re-asks a question already
  // submitted — that's checkpointed server-side the instant it's
  // answered, well before "Mark complete" is ever clicked. Resuming is
  // the whole point of this state living on the server, not just here.
  const [shownIds, setShownIds] = useState<Set<string>>(new Set(m.watch_answered_question_ids));
  const [collectedAnswers, setCollectedAnswers] = useState<Record<string, InVideoAnswer>>({});
  const [completeResult, setCompleteResult] = useState<CompleteResult | null>(null);
  // Set only by an explicit "Retake" click — mirrors QuizPanel's own
  // `retaking`. m.completed, once true from an earlier pass, never goes
  // back to false (the backend keeps the best-ever score), so this is
  // what lets the form reappear for a fresh round instead of the
  // "already completed" message swallowing it forever.
  const [retaking, setRetaking] = useState(false);
  // The furthest point actually reached via normal playback (in seconds)
  // — used to snap back a forward scrub attempt, so a learner can't jump
  // past an in-video question they haven't reached yet (rewinding to
  // re-watch is still fine). Same "honest, not tamper-proof" design as
  // watchedPct itself — the backend only ever sees the answers actually
  // submitted. Resolved to real seconds once the video's duration is
  // known (see onLoadedMetadata) — until then it just holds 0.
  const maxReachedRef = useRef(0);
  const seekedOnLoadRef = useRef(false);
  // Fires the Resources Used audit-trail hit once per mount, the first
  // time playback actually starts — not on mount alone, since a learner
  // who opens the module but never presses play hasn't "used" the
  // resource. Mirrors viewFired in ScormModuleRow below.
  const downloadLoggedRef = useRef(false);
  // Throttles how often a pure pct ping is checkpointed — no point
  // hitting the server on every single timeupdate tick.
  const lastCheckpointedPctRef = useRef(m.watch_furthest_pct);

  // On the FIRST time the video's duration becomes known, jump playback
  // to wherever the learner previously left off (server's furthest_pct)
  // — "resume mode". They're still completely free to scrub back to the
  // start and rewatch from there afterward; this only sets the starting
  // point, it doesn't lock anything.
  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v || !v.duration || seekedOnLoadRef.current) return;
    seekedOnLoadRef.current = true;
    if (m.watch_furthest_pct > 0) {
      const seconds = (m.watch_furthest_pct / 100) * v.duration;
      v.currentTime = seconds;
      maxReachedRef.current = seconds;
    }
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const pct = Math.round((v.currentTime / v.duration) * 100);
    setWatchedPct((prev) => Math.max(prev, pct));
    maxReachedRef.current = Math.max(maxReachedRef.current, v.currentTime);

    if (pct - lastCheckpointedPctRef.current >= 5 || pct >= 100) {
      lastCheckpointedPctRef.current = pct;
      checkpoint.mutate({ moduleId: m.id, watched_pct: pct });
    }

    if (!activeQuestion) {
      const due = inVideoQuestions.find((q) => !shownIds.has(q.id) && (q.trigger_time_sec ?? 0) <= v.currentTime);
      if (due) {
        v.pause();
        setActiveQuestion(due);
      }
    }
  };

  const onSeeking = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.currentTime > maxReachedRef.current + 0.75) {
      v.currentTime = maxReachedRef.current;
    }
  };

  // Defense-in-depth alongside the overlay covering the skin's own
  // play/pause button: whatever actually fires the native `play` event
  // (a click that slips through, a keyboard shortcut, autoplay-resume
  // after a tab-visibility change), a question on screen always wins —
  // immediately pause again. This is what guarantees "pause rahega chahe
  // timer ho ya na ho" rather than relying on the overlay's click-capture
  // alone.
  const onPlay = () => {
    if (activeQuestion) { videoRef.current?.pause(); return; }
    if (!downloadLoggedRef.current) {
      downloadLoggedRef.current = true;
      logDownload.mutate(m.id);
    }
  };

  const resolveActiveQuestion = (answer: InVideoAnswer | null) => {
    if (!activeQuestion) return;
    if (answer) {
      setCollectedAnswers((prev) => ({ ...prev, [activeQuestion.id]: answer }));
      // Checkpointed immediately — not held back for the eventual "Mark
      // complete" click — so a reload right after answering still counts
      // this one as already submitted (see shownIds' seeding above).
      checkpoint.mutate({
        moduleId: m.id,
        answer: { question_id: activeQuestion.id, option_id: answer.option_id ?? null, text: answer.text ?? null },
      });
    }
    setShownIds((prev) => new Set(prev).add(activeQuestion.id));
    setActiveQuestion(null);
    videoRef.current?.play();
  };

  const needsMore = watchedPct < m.threshold;
  const hasQuestions = inVideoQuestions.length > 0;
  const allAnsweredAlready = hasQuestions && inVideoQuestions.every((q) => shownIds.has(q.id));
  // Retake settings — same rule as a QUIZ module's (Module.retake_enabled/
  // retake_limit), plus any per-learner ModuleAttemptOverride already
  // folded into these by the backend. Only meaningful once the learner
  // has actually submitted at least once (attempts_used > 0) — before
  // that, finishing all the in-video questions just means they're ready
  // to click "Mark complete" for the very first time, not that a retake
  // is needed.
  const limit = m.retake_enabled ? m.retake_limit : 1;
  const canRetake = hasQuestions && (limit === null || m.attempts_used < limit);
  const showRetakeGate = hasQuestions && allAnsweredAlready && m.attempts_used > 0 && !completeResult;
  const showMarkComplete = (!m.completed || retaking) && !showRetakeGate;

  const handleComplete = () => {
    const answers: QuizAnswer[] = Object.entries(collectedAnswers).map(([question_id, a]) => ({
      question_id, option_id: a.option_id ?? null, text: a.text ?? null,
    }));
    complete.mutate(
      { moduleId: m.id, watched_pct: watchedPct, answers },
      { onSuccess: (data) => setCompleteResult(data) },
    );
  };

  const handleRetake = () => {
    retake.mutate(m.id, {
      onSuccess: () => {
        setShownIds(new Set());
        setCollectedAnswers({});
        setCompleteResult(null);
        setWatchedPct(0);
        maxReachedRef.current = 0;
        lastCheckpointedPctRef.current = 0;
        setRetaking(true);
        if (videoRef.current) videoRef.current.currentTime = 0;
      },
    });
  };

  return (
    <div className="border-b border-line-soft py-3">
      <div className="mb-2 flex items-center gap-3">
        {m.completed ? (
          <CheckCircle2 size={18} color="var(--color-success)" />
        ) : (
          <Circle size={18} color="var(--color-ink-faint)" />
        )}
        <div className="flex-1">
          <div className="text-[13.5px] text-ink">{m.title}</div>
          <div className="text-[11px] text-ink-faint">
            {MODULE_TYPE_LABEL[m.type]}
            {m.skill_count > 0 && ` · builds ${m.skill_count} skill${m.skill_count > 1 ? "s" : ""}`}
            {inVideoQuestions.length > 0 && ` · ${inVideoQuestions.length} in-video question${inVideoQuestions.length > 1 ? "s" : ""}`}
          </div>
        </div>
        {inVideoQuestions.length > 0 && (
          <LanguagePicker value={lang} onChange={setLang} available={availableLanguages} />
        )}
        {m.completed && <span className="text-[11.5px] font-medium text-success">Completed</span>}
      </div>

      {m.file_url ? (
        <div className="relative mb-2">
          <VideoPlayer title={m.title}>
            <VideoSkin className="max-h-[280px] w-full overflow-hidden rounded-lg bg-ink" style={{ aspectRatio: "16 / 9" }}>
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <Video
                ref={videoRef} src={m.file_url} onTimeUpdate={onTimeUpdate} onSeeking={onSeeking} onPlay={onPlay}
                onLoadedMetadata={onLoadedMetadata}
              />
            </VideoSkin>
          </VideoPlayer>
          {activeQuestion && (
            <InVideoQuestionOverlay question={activeQuestion} lang={lang} onResolve={resolveActiveQuestion} />
          )}
        </div>
      ) : (
        <div className="mb-2 flex h-[140px] items-center justify-center rounded-lg bg-ink">
          <PlayCircle size={32} color="rgba(255,255,255,0.5)" />
        </div>
      )}

      {completeResult?.video_question_results.length ? (
        <div className="mb-2 flex flex-col gap-1">
          {completeResult.video_total_points !== null && (
            <p className="text-[12px] font-medium text-ink">
              Marks: {completeResult.video_earned_points}/{completeResult.video_total_points}
            </p>
          )}
          {completeResult.video_question_results.map((r, i) => (
            <div key={r.question_id} className="flex items-center gap-1.5 text-[11.5px]">
              {r.correct ? <CheckCircle2 size={12} color="var(--color-success)" /> : <XCircle size={12} color="var(--color-danger)" />}
              <span className="text-ink-soft">In-video question {i + 1} — {r.correct ? "correct" : "not correct"}</span>
            </div>
          ))}
        </div>
      ) : null}

      {showMarkComplete && (
        <>
          <div className="mb-1.5 text-[11.5px] text-ink-faint">
            Watched {watchedPct}% · need {m.threshold}% to mark this complete
            {m.video_question_min_correct !== null &&
              ` · ${shownIds.size}/${inVideoQuestions.length} in-video questions answered, need ${m.video_question_min_correct} correct`}
          </div>
          {complete.isError && (
            <div className="mb-1.5 text-[11px] text-danger">
              {(complete.error as Error)?.message || "Couldn't mark this complete. Try again."}
            </div>
          )}
          <button
            onClick={handleComplete}
            disabled={needsMore || !!activeQuestion || complete.isPending}
            title={needsMore ? `Keep watching — ${m.threshold - watchedPct}% to go` : undefined}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-40"
          >
            {complete.isPending && <Loader2 size={12} className="animate-spin" />}
            {markCompleteLabel}
          </button>
        </>
      )}

      {showRetakeGate && (
        <>
          <div className="mb-1.5 text-[11.5px] text-ink-faint">
            {m.completed
              ? `You've already passed this video's in-video questions${m.score !== null ? ` — scored ${m.score}%` : ""}.`
              : "You've already answered every in-video question on your last attempt."}
            {" "}Replaying the video won't ask them again — watch it as many times as you like.
          </div>
          {retake.isError && (
            <div className="mb-1.5 text-[11px] text-danger">
              {(retake.error as Error)?.message || "Couldn't start a retake. Try again."}
            </div>
          )}
          {canRetake ? (
            <button
              onClick={handleRetake}
              disabled={retake.isPending}
              className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[12px] font-medium text-ink disabled:opacity-40"
            >
              {retake.isPending && <Loader2 size={12} className="animate-spin" />}
              {m.completed ? "Retake for a higher score" : "Retake to try for a passing score"}
              {limit !== null && ` (${m.attempts_used}/${limit} attempts used)`}
            </button>
          ) : (
            <p className="text-[11.5px] text-danger">
              You've used all {limit} attempt{limit === 1 ? "" : "s"} allowed for this video's questions — you can still rewatch the video anytime.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** A module this course's sequential-unlock order, or one of the
 * module's own restrictions (a date window, a profile match, a prior
 * module's score), hasn't opened up yet — no player, no quiz, no "mark
 * complete", just what it is and why not. The backend already strips
 * file_url/questions for a locked module, so there's nothing to render
 * even if this didn't exist; this is purely the honest, greyed-out
 * explanation of why, straight from lock_reason rather than guessed here. */
function LockedRow({ module: m }: { module: LearnerModule }) {
  return (
    <div className="flex items-center gap-3 border-b border-line-soft py-3 opacity-50">
      <Lock size={18} color="var(--color-ink-faint)" />
      <div className="flex-1">
        <div className="text-[13.5px] text-ink-faint">{m.title}</div>
        <div className="text-[11px] text-ink-faint">
          {MODULE_TYPE_LABEL[m.type]} · {m.lock_reason ?? "Locked"}
        </div>
      </div>
    </div>
  );
}

/** Row for a non-quiz module — shows a "Mark complete" button until done.
 * WATCH and SCORM are the exceptions: a WATCH module expands into a real
 * player with watch-% tracking (WatchPlayer, above), and a SCORM module's
 * own package decides when it's done (via the JS API shim), so both show
 * the actual player inline instead of a bare button. */
/** A SCORM module's row — mounts the ScormPlayer (the JS-API shim +
 * sandboxed iframe) and wires its three callbacks onto the matching
 * backend calls: onCommit checkpoints resume state on every
 * LMSCommit/Commit (never gated, not an attempt), onComplete maps the
 * package's own reported score/pass-fail onto the real module-complete
 * call (which is what records a QuizAttempt row and, on pass, the
 * module as done), and onRetake resets the server's saved CMI state so
 * the package starts fresh — same attempts gate as a quiz retake. */
function ScormModuleRow({
  module: m, courseId, complete,
}: { module: LearnerModule; courseId: string; complete: ReturnType<typeof useCompleteModule> }) {
  const checkpoint = useCheckpointScormProgress(courseId);
  const retake = useRetakeScormModule(courseId);
  const logDownload = useLogResourceDownload(courseId);
  // retake.mutate clears scorm_cmi server-side and invalidates the course
  // query, but the player should remount with a BLANK cmi the instant the
  // learner clicks Retake, not only once the refetch lands — this local
  // override is that bridge; `m.scorm_cmi` takes back over once the
  // refetched module confirms it's actually {} now.
  const [cmiOverride, setCmiOverride] = useState<Record<string, string> | null>(null);
  // Drops the local override the moment the refetched course confirms
  // the server-side CMI is actually blank now — avoids a flash of the
  // just-cleared (stale-cached) state while the invalidated query is
  // still in flight.
  useEffect(() => {
    if (cmiOverride !== null && Object.keys(m.scorm_cmi).length === 0) setCmiOverride(null);
  }, [cmiOverride, m.scorm_cmi]);

  const limit = m.retake_enabled ? m.retake_limit : 1;
  const retakeAllowed = limit === null || m.attempts_used < limit;

  // Moodle's bare "View the activity" completion mode: the admin wants
  // this module done the instant the learner opens the package, with no
  // CMI signal needed at all. Fire it once, as soon as the player (and
  // therefore the package) is on screen — not on every render, and never
  // more than once per mount, since complete.mutate is itself idempotent
  // server-side but there's no reason to keep calling it.
  const viewFired = useRef(false);
  useEffect(() => {
    if (m.scorm_completion_view && !m.completed && m.scorm_launch_path && !viewFired.current) {
      viewFired.current = true;
      complete.mutate({ moduleId: m.id });
    }
  }, [m.scorm_completion_view, m.completed, m.scorm_launch_path, m.id, complete]);

  // Resources Used audit-trail hit — fires once per mount, as soon as the
  // package is actually on screen (same "the package is open" signal
  // scorm_completion_view uses above), not on every render.
  const downloadLoggedRef = useRef(false);
  useEffect(() => {
    if (m.scorm_launch_path && !downloadLoggedRef.current) {
      downloadLoggedRef.current = true;
      logDownload.mutate(m.id);
    }
  }, [m.scorm_launch_path, m.id, logDownload]);

  return (
    <div className="border-b border-line-soft py-3">
      <div className="mb-2 flex items-center gap-3">
        {m.completed ? (
          <CheckCircle2 size={18} color="var(--color-success)" />
        ) : (
          <Circle size={18} color="var(--color-ink-faint)" />
        )}
        <div className="flex-1">
          <div className="text-[13.5px] text-ink">{m.title}</div>
          <div className="text-[11px] text-ink-faint">
            {MODULE_TYPE_LABEL[m.type]}
            {m.skill_count > 0 && ` · builds ${m.skill_count} skill${m.skill_count > 1 ? "s" : ""}`}
            {m.attempts_used > 0 &&
              ` · ${m.attempts_used} attempt${m.attempts_used === 1 ? "" : "s"} used${limit !== null ? ` of ${limit}` : ""}`}
          </div>
        </div>
      </div>
      {complete.isError && (
        <div className="mb-2 text-[11px] text-danger">
          {(complete.error as Error)?.message || "Couldn't record this attempt. Try again."}
        </div>
      )}
      {m.scorm_launch_path ? (
        <ScormPlayer
          key={m.id}
          courseId={courseId} moduleId={m.id} launchPath={m.scorm_launch_path} version={m.scorm_version}
          completed={m.completed} score={m.score} retakeAllowed={retakeAllowed}
          initialCmi={cmiOverride ?? m.scorm_cmi}
          retaking={cmiOverride !== null}
          onCommit={(cmi) => checkpoint.mutate({ moduleId: m.id, cmi })}
          onComplete={(result) =>
            complete.mutate({
              moduleId: m.id,
              scorm_score: result.score ?? undefined,
              scorm_passed: result.passed,
              scorm_status: result.status ?? undefined,
            })
          }
          onRetake={() => {
            setCmiOverride({});
            retake.mutate(m.id);
          }}
        />
      ) : (
        <div className="text-[12.5px] text-ink-faint">This module's SCORM package isn't ready yet.</div>
      )}
    </div>
  );
}

function ModuleRow({
  module: m, courseId, onOpenQuiz,
}: { module: LearnerModule; courseId: string; onOpenQuiz?: () => void }) {
  const markCompleteLabel = useUIString("learn.mark_complete_button");
  const complete = useCompleteModule(courseId);

  if (m.locked) {
    return <LockedRow module={m} />;
  }

  if (m.type === "watch") {
    return <WatchPlayer module={m} courseId={courseId} />;
  }

  if (m.type === "scorm") {
    return <ScormModuleRow module={m} courseId={courseId} complete={complete} />;
  }

  // Quiz modules aren't "completed" by clicking a button here — passing
  // the quiz (over on the Quiz tab, see CourseViewPage's QuizPanel) is
  // what marks them complete. So this row's only job is to get the
  // learner there: the whole row is a button that switches the page to
  // the Quiz tab, same destination the top-nav "Quiz" tab opens.
  if (m.type === "quiz") {
    return (
      <button
        type="button"
        onClick={onOpenQuiz}
        className="flex w-full items-center gap-3 border-b border-line-soft py-3 text-left"
      >
        {m.completed ? (
          <CheckCircle2 size={18} color="var(--color-success)" />
        ) : (
          <Circle size={18} color="var(--color-ink-faint)" />
        )}
        <div className="flex-1">
          <div className="text-[13.5px] text-ink">{m.title}</div>
          <div className="text-[11px] text-ink-faint">
            {MODULE_TYPE_LABEL[m.type]}
            {m.skill_count > 0 && ` · builds ${m.skill_count} skill${m.skill_count > 1 ? "s" : ""}`}
          </div>
        </div>
        {m.completed && <span className="text-[11.5px] font-medium text-success">Completed</span>}
        <ChevronRight size={16} color="var(--color-ink-faint)" />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3 border-b border-line-soft py-3">
      {m.completed ? (
        <CheckCircle2 size={18} color="var(--color-success)" />
      ) : (
        <Circle size={18} color="var(--color-ink-faint)" />
      )}
      <div className="flex-1">
        <div className="text-[13.5px] text-ink">{m.title}</div>
        <div className="text-[11px] text-ink-faint">
          {MODULE_TYPE_LABEL[m.type]}
          {m.skill_count > 0 && ` · builds ${m.skill_count} skill${m.skill_count > 1 ? "s" : ""}`}
        </div>
        {complete.isError && (
          <div className="mt-1 text-[11px] text-danger">
            {(complete.error as Error)?.message || "Couldn't mark this complete. Try again."}
          </div>
        )}
      </div>
      {m.completed ? (
        <span className="text-[11.5px] font-medium text-success">Completed</span>
      ) : (
        <button
          onClick={() => complete.mutate({ moduleId: m.id })}
          disabled={complete.isPending}
          className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-60"
        >
          {complete.isPending && <Loader2 size={12} className="animate-spin" />}
          {markCompleteLabel}
        </button>
      )}
    </div>
  );
}

/** A per-question countdown for QuizPanel — same "skip, never scored as
 * wrong" idea as InVideoQuestionOverlay's timer, just rendered as a small
 * inline badge next to a question instead of pausing anything, since a
 * plain quiz shows every question on one page rather than one at a time.
 * Fires onExpire exactly once when it hits 0; the parent decides what
 * that means (lock the question, treat it as answered-enough-to-submit). */
function QuestionTimer({ seconds, onExpire }: { seconds: number; onExpire: () => void }) {
  const [left, setLeft] = useState(seconds);
  const firedRef = useRef(false);
  useEffect(() => {
    const interval = setInterval(() => {
      setLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!firedRef.current) { firedRef.current = true; onExpire(); }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <span className={cn("inline-flex items-center gap-1 text-[10.5px]", left <= 5 ? "text-danger" : "text-ink-faint")}>
      <Clock size={10} /> {left}s
    </span>
  );
}

/** Interactive quiz — radio answers per question, scored server-side on submit. */
// One question's working answer — option_id for MCQ/TRUE_FALSE, text for
// SHORT_ANSWER (mirrors QuizAnswer, see lib/types.ts).
type Answer = { option_id?: string; text?: string };

function QuizPanel({ module: quizModule, courseId }: { module: LearnerModule; courseId: string }) {
  const submitQuizLabel = useUIString("learn.submit_quiz_button");
  const submit = useSubmitQuiz(courseId);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  // Questions whose own timer (set per-question, or via the authoring
  // UI's module-wide default — see module-editor.tsx) ran out — locked
  // from further editing, and treated as "answered enough to submit"
  // even with nothing picked (a skip, never scored as wrong — same rule
  // as an in-video question's timeout, see InVideoQuestionOverlay).
  const [expiredIds, setExpiredIds] = useState<Set<string>>(new Set());
  // Explicitly chosen to retake after an EARLIER pass (loaded already
  // completed, before this render submitted anything) — without this,
  // resetting `result` after a just-submitted retake would just fall
  // back into the "already passed" card below instead of the form.
  const [retaking, setRetaking] = useState(false);
  // Language this quiz's questions render in — see LanguagePicker/
  // collectAvailableLanguages/resolveMlang in lib/mlang.ts. Opens on the
  // module's own default_quiz_language if the admin set one, else "en";
  // the learner can freely switch it, purely client-side.
  const availableLanguages = collectAvailableLanguages(quizModule.questions);
  const [lang, setLang] = useState(quizModule.default_quiz_language || DEFAULT_LANGUAGE_CODE);

  // Retake limit as admin-configured — retake_enabled off means exactly
  // 1 attempt ever, same rule the backend enforces (see Module's
  // docstring); null = unlimited. attempts_used is this learner's count
  // BEFORE any attempt made during this page load.
  const limit = quizModule.retake_enabled ? quizModule.retake_limit : 1;
  const attemptsLabel = limit !== null ? `attempt ${quizModule.attempts_used + 1} of ${limit}` : `attempt ${quizModule.attempts_used + 1}`;

  if (quizModule.completed && !result && !retaking) {
    const canRetake = limit === null || quizModule.attempts_used < limit;
    return (
      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="font-head text-[15px] text-ink">{quizModule.title}</div>
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-success-soft px-3 py-3">
          <CheckCircle2 size={14} color="var(--color-success)" />
          <span className="text-[12.5px] text-ink">
            You've already passed this quiz{quizModule.score !== null && ` — best score ${quizModule.score}%`}.
          </span>
        </div>
        {canRetake ? (
          <button
            onClick={() => setRetaking(true)}
            className="mt-3 self-start rounded-lg border border-line px-3 py-1.5 text-[12px] font-medium text-ink"
          >
            Retake for a higher score{limit !== null && ` (${quizModule.attempts_used}/${limit} attempts used)`}
          </button>
        ) : (
          <p className="mt-2 text-[11.5px] text-ink-faint">
            You've used all {limit} attempt{limit === 1 ? "" : "s"} allowed on this quiz.
          </p>
        )}
      </div>
    );
  }

  const hasRealAnswer = (q: LearnerModule["questions"][number]) => {
    const a = answers[q.id];
    if (!a) return false;
    return q.type === "short_answer" ? !!(a.text ?? "").trim() : !!a.option_id;
  };
  const isAnswered = (q: LearnerModule["questions"][number]) => expiredIds.has(q.id) || hasRealAnswer(q);
  const allAnswered = quizModule.questions.every(isAnswered);

  function handleSubmit() {
    // A question whose timer ran out with nothing picked is omitted
    // entirely, same "skip, not a wrong answer" rule as an in-video
    // question's timeout — see _score_questions' docstring on the backend.
    const payload: QuizAnswer[] = quizModule.questions.filter(hasRealAnswer).map((q) => ({
      question_id: q.id,
      option_id: answers[q.id]?.option_id ?? null,
      text: answers[q.id]?.text ?? null,
    }));
    submit.mutate(
      { moduleId: quizModule.id, answers: payload },
      { onSuccess: (data) => setResult(data) }
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="font-head text-[15px] text-ink">{quizModule.title}</div>
        <LanguagePicker value={lang} onChange={setLang} available={availableLanguages} />
      </div>
      <div className="mt-1 text-[12.5px] text-ink-soft">
        {quizModule.questions.length} question{quizModule.questions.length > 1 ? "s" : ""} · pass mark{" "}
        {quizModule.threshold}% · {attemptsLabel}
      </div>

      {result ? (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-lg bg-primary-soft px-3 py-2">
            <CheckCircle2 size={13} color="var(--color-primary)" />
            <span className="text-[11.5px] text-ink">Your answers were submitted and recorded.</span>
          </div>
          <div
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-3",
              result.passed ? "bg-success-soft" : "bg-danger-soft"
            )}
          >
            {result.passed ? (
              <CheckCircle2 size={14} color="var(--color-success)" />
            ) : (
              <XCircle size={14} color="var(--color-danger)" />
            )}
            <span className="text-[12.5px] text-ink">
              Scored {result.score}% · {result.earned_points}/{result.total_points} marks
              {" "}({result.passed ? "passed" : `needed ${result.threshold}% to pass`})
              {result.course_completed && " · course completed 🎉"}
            </span>
          </div>

          <p className="text-[11px] text-ink-faint">
            {result.attempts_remaining !== null
              ? `${result.attempts_used} attempt${result.attempts_used === 1 ? "" : "s"} used · ${result.attempts_remaining} remaining`
              : `${result.attempts_used} attempt${result.attempts_used === 1 ? "" : "s"} used`}
          </p>

          <div className="flex flex-col gap-2">
            {quizModule.questions.map((q, qi) => {
              const r = result.results.find((x) => x.question_id === q.id);
              return (
                <div key={q.id} className="flex items-start gap-2 rounded-lg border border-line-soft p-2.5">
                  {r?.correct ? (
                    <CheckCircle2 size={13} color="var(--color-success)" className="mt-0.5 shrink-0" />
                  ) : (
                    <XCircle size={13} color="var(--color-danger)" className="mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-ink">{qi + 1}. {resolveMlang(q.text, lang) ?? "(image question)"}</p>
                    {!r?.correct && (
                      <p className="mt-0.5 text-[11.5px] text-danger">That wasn't correct — recorded as submitted either way.</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {result.retake_allowed ? (
            <button
              onClick={() => { setResult(null); setExpiredIds(new Set()); setRetaking(true); }}
              className="self-start rounded-lg border border-line px-3 py-1.5 text-[12px] font-medium text-ink"
            >
              {result.passed ? "Retake for a higher score" : "Retake to try for a passing score"}
            </button>
          ) : !result.passed ? (
            <p className="text-[11.5px] text-danger">
              No more attempts allowed on this quiz — talk to your instructor if you need another chance.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {quizModule.questions.map((q, qi) => {
            const expired = expiredIds.has(q.id);
            return (
              <div key={q.id} className={expired ? "opacity-50" : undefined}>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] text-ink">
                    {qi + 1}. {resolveMlang(q.text, lang)}{" "}
                    <span className="text-[10.5px] text-ink-faint">({q.points} mark{q.points === 1 ? "" : "s"})</span>
                  </div>
                  {q.timer_seconds !== null && !expired && (
                    <QuestionTimer seconds={q.timer_seconds} onExpire={() => setExpiredIds((s) => new Set(s).add(q.id))} />
                  )}
                  {expired && <span className="text-[10.5px] text-danger shrink-0">Time&apos;s up</span>}
                </div>
                {q.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={q.image_url} alt="" className="mt-1.5 max-h-40 rounded-lg border border-line-soft object-contain" />
                )}

                {q.type === "short_answer" ? (
                  <input
                    value={answers[q.id]?.text ?? ""} disabled={expired}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: { text: e.target.value } }))}
                    placeholder="Your answer (in English)"
                    className="mt-1.5 w-full rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] outline-none disabled:cursor-not-allowed"
                  />
                ) : (
                  <div className="mt-1.5 flex flex-col gap-1">
                    {q.options.map((opt) => (
                      <label key={opt.id} className="flex items-center gap-2 py-0.5">
                        <input
                          type="radio"
                          name={q.id} disabled={expired}
                          checked={answers[q.id]?.option_id === opt.id}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: { option_id: opt.id } }))}
                        />
                        {opt.image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={opt.image_url} alt="" className="h-10 w-10 flex-shrink-0 rounded-md border border-line-soft object-cover" />
                        )}
                        {opt.text && <span className="text-[12.5px] text-ink-soft">{resolveMlang(opt.text, lang)}</span>}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {submit.isError && (
            <div className="text-[12px] text-danger">
              {(submit.error as Error)?.message || "Couldn't submit the quiz. Try again."}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={!allAnswered || submit.isPending}
            className="flex items-center justify-center gap-1.5 self-start rounded-lg bg-primary px-4 py-2 text-[12.5px] font-medium text-white disabled:opacity-50"
          >
            {submit.isPending && <Loader2 size={12} className="animate-spin" />}
            {submitQuizLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export default function CourseViewPage() {
  const { id } = useParams<{ id: string }>();
  const { data: course, isLoading, isError } = useMyCourse(id);
  const [tab, setTab] = useState<TabId>("content");
  // Which quiz to show on the Quiz tab, when a course has more than one
  // quiz-type module — previously this page just grabbed the course's
  // FIRST quiz module unconditionally, so a second (or third) quiz could
  // never be reached: clicking it in the Modules list, or even the
  // top-nav Quiz tab, always re-opened the first one. null means
  // "nothing explicitly picked yet" — see quizModule below for the
  // default that's used in that case.
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const { data: resolvedStrings } = useResolvedUIStrings();
  const tabLabel = (t: (typeof TABS)[number]): string => {
    const key = TAB_LABEL_KEYS[t.id];
    if (!key) return t.label;
    return resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? t.label;
  };

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1080px] px-4 py-3 md:px-0">
        <div className="mb-3 h-4 w-40 animate-pulse rounded bg-line-soft" />
        <div className="h-[190px] animate-pulse rounded-lg bg-line-soft" />
      </div>
    );
  }

  if (isError || !course) {
    return (
      <div className="mx-auto w-full max-w-[1080px] px-4 py-3 md:px-0">
        <BackLink label="My Courses" />
        <p className="mt-6 text-[13px] text-ink-faint">
          This course couldn’t be found, or it hasn’t been assigned to you.
        </p>
      </div>
    );
  }

  const mods = course.modules;
  const quizModules = mods.filter((m) => m.type === "quiz" && m.questions.length > 0);
  // Explicit pick wins; otherwise default to the first not-yet-passed
  // quiz (so opening the Quiz tab cold lands somewhere useful), falling
  // back to the first quiz at all once everything's passed.
  const quizModule =
    quizModules.find((m) => m.id === selectedQuizId) ?? quizModules.find((m) => !m.completed) ?? quizModules[0];

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1080px] flex-1 flex-col">
      <div className="flex items-center gap-2 px-4 py-3 md:px-0">
        <BackLink label={course.title} />
      </div>

      <div className="flex-1 px-4 pb-6 md:px-0">
        <div className="flex border-b border-line-soft">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5",
                tab === t.id ? "border-primary" : "border-transparent"
              )}
            >
              <t.icon size={13} color={tab === t.id ? "var(--color-primary)" : "var(--color-ink-faint)"} />
              <span className={cn("text-xs", tab === t.id ? "text-ink" : "text-ink-faint")}>{tabLabel(t)}</span>
            </button>
          ))}
        </div>

        {course.locked && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-line-soft bg-line-soft/40 px-4 py-3">
            <Lock size={16} color="var(--color-ink-faint)" />
            <span className="text-[12.5px] text-ink-faint">
              {course.locked_reason ?? "This course is locked until a prerequisite is complete."}
            </span>
          </div>
        )}

        <div className="py-4">
          {tab === "content" && (
            <div className="flex flex-col gap-0.5">
              {mods.map((m) => (
                <ModuleRow
                  key={m.id} module={m} courseId={course.id}
                  onOpenQuiz={() => { setSelectedQuizId(m.id); setTab("quiz"); }}
                />
              ))}
              {mods.length === 0 && (
                <div className="text-[13px] text-ink-faint">No modules published for this course yet.</div>
              )}
            </div>
          )}

          {tab === "summary" && (
            <div className="flex items-center gap-2 rounded-lg bg-primary-soft px-4 py-6">
              <Sparkles size={14} color="var(--color-primary)" />
              <span className="text-[12.5px] text-ink">
                AI summary generates once you’ve watched this module’s content.
              </span>
            </div>
          )}

          {tab === "quiz" && (
            <div>
              {/* Only shown when the course actually has more than one
               * quiz — lets a learner switch between them without going
               * back to the Modules tab, and makes which one is active
               * explicit (this is the thing that was missing before). */}
              {quizModules.length > 1 && (
                <div className="mb-4 flex flex-wrap gap-2">
                  {quizModules.map((qm) => (
                    <button
                      key={qm.id} type="button" onClick={() => setSelectedQuizId(qm.id)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium",
                        qm.id === quizModule?.id ? "border-primary bg-primary-soft text-primary" : "border-line text-ink-faint"
                      )}
                    >
                      {qm.completed && <CheckCircle2 size={12} color={qm.id === quizModule?.id ? "var(--color-primary)" : "var(--color-success)"} />}
                      {qm.title}
                    </button>
                  ))}
                </div>
              )}
              {quizModule ? (
                quizModule.locked ? (
                  <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-6">
                    <Lock size={14} color="var(--color-ink-faint)" />
                    <span className="text-[12.5px] text-ink-faint">{quizModule.lock_reason ?? "This quiz is locked."}</span>
                  </div>
                ) : (
                  <QuizPanel key={quizModule.id} module={quizModule} courseId={course.id} />
                )
              ) : (
                <div className="text-[13px] text-ink-faint">No quiz on this course yet.</div>
              )}
            </div>
          )}

          {tab === "announcements" && <CourseAnnouncementsPanel courseId={course.id} />}

          {tab === "assessments" && <CourseAssessmentsPanel courseId={course.id} />}

          {tab === "reviews" && <CourseReviewsPanel courseId={course.id} />}
        </div>
      </div>
    </div>
  );
}
