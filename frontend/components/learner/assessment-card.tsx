"use client";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { AttemptStatus, MyAssignment } from "@/lib/types";

export type AssessmentBucket = "available" | "in_progress" | "completed" | "expired";

/** One assignment's bucket, derived client-side — same "don't store a
 * category, compute it" rule as everything else in this feature
 * (availability_state, AttemptStatus's own Scheduled/Active labels).
 * Shared by My Assessments' own tabs and the course-embedded tab's
 * action-button choice (components/learner/course-assessments-panel.tsx). */
export function bucketOf(a: MyAssignment): AssessmentBucket {
  const finalized: AttemptStatus[] = ["abandoned", "expired"];
  if (a.my_latest_attempt_status === "in_progress") return "in_progress";
  if ((a.my_latest_attempt_status && finalized.includes(a.my_latest_attempt_status)) || a.availability_state === "closed") return "expired";
  if (a.my_latest_attempt_status === "passed" || a.my_latest_attempt_status === "failed" || a.my_latest_attempt_status === "pending_evaluation") return "completed";
  return "available";
}

/** One card — used by both My Assessments (components/app route) and
 * the course-embedded Assessments tab (course-assessments-panel.tsx) —
 * the doc's own "same interface used both places" rule. Kept as its
 * own component file (not exported from the page) because a Next.js
 * App Router page.tsx may only export the page itself plus a small
 * fixed set of special exports (metadata, etc.) — any other named
 * export fails the build. */
export function AssessmentCard({ a, str }: { a: MyAssignment; str: (key: string, vars?: Record<string, string | number>) => string }) {
  const router = useRouter();
  const { org } = useParams<{ org: string }>();
  const bucket = bucketOf(a);
  const buttonKey = bucket === "in_progress" ? "learner_assessments.resume_button"
    : bucket === "completed" || bucket === "expired" ? "learner_assessments.view_result_button"
    : "learner_assessments.start_button";

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-ink">{a.assessment_name}</p>
        <p className="text-[11px] text-ink-faint">
          {a.total_marks} marks · {str("admin_assessments.passing_marks_label")}: {a.passing_marks} ·{" "}
          {a.duration_minutes ? `${a.duration_minutes} min` : str("learner_assessments.untimed")} ·{" "}
          {a.attempts_used}/{a.max_attempts}
        </p>
      </div>
      <Button size="sm" onClick={() => router.push(`/${org}/learn/assessments/${a.assignment_id}`)}>{str(buttonKey)}</Button>
    </div>
  );
}
