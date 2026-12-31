"use client";
import { ClipboardList } from "lucide-react";
import { Topbar } from "@/components/shell/topbar";
import { AssessmentCard, bucketOf, type AssessmentBucket } from "@/components/learner/assessment-card";
import { useMyAssignments } from "@/lib/hooks/use-assessments";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { MyAssignment } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const TABS: AssessmentBucket[] = ["available", "in_progress", "completed", "expired"];
const TAB_KEY: Record<AssessmentBucket, string> = {
  available: "learner_assessments.tab_available", in_progress: "learner_assessments.tab_in_progress",
  completed: "learner_assessments.tab_completed", expired: "learner_assessments.tab_expired",
};
const EMPTY_KEY: Record<AssessmentBucket, string> = {
  available: "learner_assessments.empty_available", in_progress: "learner_assessments.empty_in_progress",
  completed: "learner_assessments.empty_completed", expired: "learner_assessments.empty_expired",
};

/** "My Assessments" — Phase 5's own learner-facing home for the
 * Independent Assessment Management System. Available/In Progress/
 * Completed/Expired per the doc's own tab layout, each bucket derived
 * client-side via bucketOf (see components/learner/assessment-card.tsx). */
export default function MyAssessmentsPage() {
  const { data: assignments, isLoading, isError } = useMyAssignments();
  const pageTitle = useUIString("learner_nav.my_assessments");
  const str = useStr();

  const buckets: Record<AssessmentBucket, MyAssignment[]> = { available: [], in_progress: [], completed: [], expired: [] };
  (assignments ?? []).forEach((a) => buckets[bucketOf(a)].push(a));

  return (
    <>
      <Topbar title={pageTitle} />
      <div className="mx-auto w-full max-w-[1080px] flex-1 px-4 pb-6 pt-3 md:px-8 md:pt-6">
        <p className="mb-4 max-w-[560px] text-[11.5px] text-ink-faint">{str("learner_assessments.page_description")}</p>

        {isLoading && <p className="text-sm text-ink-faint">{str("learner_assessments.loading")}</p>}
        {isError && <p className="text-sm text-danger">{str("assessments.load_error")}</p>}

        {!isLoading && !isError && (
          <div className="flex flex-col gap-6">
            {TABS.map((tab) => (
              <div key={tab}>
                <h2 className="mb-2.5 text-sm font-medium text-ink">{str(TAB_KEY[tab])}</h2>
                {buckets[tab].length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface px-6 py-8 text-center">
                    <ClipboardList className="h-5 w-5 text-ink-faint" />
                    <p className="text-xs text-ink-faint">{str(EMPTY_KEY[tab])}</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {buckets[tab].map((a) => <AssessmentCard key={a.assignment_id} a={a} str={str} />)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
