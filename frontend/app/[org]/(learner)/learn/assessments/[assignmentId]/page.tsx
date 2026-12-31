"use client";
import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { AssessmentAttemptFlow } from "@/components/learner/assessment-attempt-flow";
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

/** One assignment's own attempt page — thin route wrapper around the
 * shared AssessmentAttemptFlow (see that component's own docstring on
 * why the flow itself lives there and not here). */
export default function AssessmentAttemptPage({ params }: { params: Promise<{ org: string; assignmentId: string }> }) {
  const { org: orgSlug, assignmentId } = use(params);
  const pageTitle = useUIString("learner_nav.my_assessments");
  const str = useStr();

  return (
    <>
      <Topbar title={pageTitle} />
      <AssessmentAttemptFlow assignmentId={assignmentId} backHref={`/${orgSlug}/learn/assessments`} str={str} />
    </>
  );
}
