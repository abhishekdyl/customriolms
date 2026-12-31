"use client";
import { ClipboardList } from "lucide-react";
import { useMyAssignments } from "@/lib/hooks/use-assessments";
import { AssessmentCard } from "@/components/learner/assessment-card";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

/** Course-embedded "Assessments" tab — the doc's own rule 6: "same
 * interface used both places" as My Assessments, not a second system.
 * Reuses AssessmentCard (same card, same Start/Resume/View-result
 * logic) filtered down to this one course's own COURSE-type targets —
 * MyAssignmentOut.course_ids carries exactly that, so no separate
 * course-scoped endpoint was needed (see list_my_assignments's own
 * docstring). */
export function CourseAssessmentsPanel({ courseId }: { courseId: string }) {
  const { data: assignments, isLoading } = useMyAssignments();
  const str = useStr();
  const shown = (assignments ?? []).filter((a) => a.course_ids.includes(courseId));

  if (isLoading) return <p className="text-[13px] text-ink-faint">{str("learner_assessments.loading")}</p>;

  if (shown.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center">
        <ClipboardList className="h-5 w-5 text-ink-faint" />
        <p className="text-xs text-ink-faint">{str("learner_assessments.course_tab_empty")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {shown.map((a) => <AssessmentCard key={a.assignment_id} a={a} str={str} />)}
    </div>
  );
}
