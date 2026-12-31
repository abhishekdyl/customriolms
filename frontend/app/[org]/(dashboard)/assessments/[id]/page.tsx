"use client";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, BookOpen, ClipboardCheck, Users } from "lucide-react";
import { AssessmentForm, assessmentToInput } from "@/components/shell/assessments/assessment-form";
import { AssignmentsPanel } from "@/components/shell/assessments/assignment-panel";
import { AttemptsPanel } from "@/components/shell/assessments/attempts-panel";
import { ReportsPanel } from "@/components/shell/assessments/reports-panel";
import { useAssessment, useUpdateAssessment } from "@/lib/hooks/use-assessments";
import { ApiError } from "@/lib/api-client";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { cn } from "@/lib/utils";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const TABS = [
  { id: "builder", icon: BookOpen },
  { id: "assignments", icon: Users },
  { id: "attempts", icon: ClipboardCheck },
  { id: "reports", icon: BarChart3 },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** One assessment's own detail page — Builder (identity/settings/
 * questions, via the shared AssessmentForm), Assignments (who it's
 * assigned to) and Attempts & Submissions (how they did), each its own
 * tab inside a single page with client-side state, same pattern as
 * courses/[id]/page.tsx's own TABS array rather than separate routes —
 * these three only ever make sense in the context of one specific
 * assessment, so there's no reason to deep-link each as its own URL
 * the way the top-level All-Assessments/Create-Assessment pair are. */
export default function AssessmentDetailPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: orgSlug, id } = use(params);
  const router = useRouter();
  const { data: assessment, isLoading, isError } = useAssessment(id);
  const update = useUpdateAssessment();
  const str = useStr();
  const assessmentsLabel = useUIString("nav.assessments");
  const [tab, setTab] = useState<TabId>("builder");

  const tabLabel = (t: TabId) => str({
    builder: "admin_assessments.tab_builder", assignments: "admin_assessments.tab_assignments",
    attempts: "admin_assessments.tab_attempts", reports: "admin_assessments.tab_reports",
  }[t]);

  if (isLoading) return <div className="p-8"><p className="text-sm text-ink-faint">{str("assessments.loading")}</p></div>;
  if (isError || !assessment) return <div className="p-8"><p className="text-sm text-danger">{str("assessments.load_error")}</p></div>;

  return (
    <div className="p-8">
      <button onClick={() => router.push(`/${orgSlug}/assessments`)} className="mb-4 flex items-center gap-1.5 text-xs text-ink-soft hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> {str("admin_assessments.back_to_assessments")}
      </button>
      <h1 className="mb-6 font-head text-xl text-ink">{assessment.name || assessmentsLabel}</h1>

      <div className="mb-6 flex gap-1 border-b border-line-soft">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1 text-xs font-medium",
              tab === t.id ? "border-ink text-ink" : "border-transparent text-ink-faint hover:text-ink-soft",
            )}
          >
            <t.icon className="h-3.5 w-3.5" /> {tabLabel(t.id)}
          </button>
        ))}
      </div>

      {tab === "builder" && (
        <div className="max-w-3xl">
          <AssessmentForm
            // Remounts whenever the server's own question list changes
            // size (e.g. right after Import-from-Bank) — the form's
            // local `questions` state is only ever seeded once on
            // mount, so without this key the newly-imported questions
            // wouldn't show up until a manual page refresh.
            key={`${assessment.id}-${assessment.version}-${assessment.questions.length}`}
            initial={assessmentToInput(assessment)}
            assessmentId={assessment.id}
            saving={update.isPending}
            saveLabel={str("admin_assessments.save_button")}
            savingLabel={str("admin_assessments.saving")}
            error={update.isError ? (update.error instanceof ApiError ? update.error.message : str("admin_assessments.update_error")) : null}
            str={str}
            onSave={(body) => update.mutate({ id: assessment.id, body })}
          />
        </div>
      )}

      {tab === "assignments" && <AssignmentsPanel assessmentId={assessment.id} assessmentStatus={assessment.status} str={str} />}
      {tab === "attempts" && <AttemptsPanel assessmentId={assessment.id} str={str} />}
      {tab === "reports" && <ReportsPanel assessmentId={assessment.id} str={str} />}
    </div>
  );
}
