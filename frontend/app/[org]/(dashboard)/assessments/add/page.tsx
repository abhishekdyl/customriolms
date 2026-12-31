"use client";
import { use } from "react";
import { useRouter } from "next/navigation";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { AssessmentForm } from "@/components/shell/assessments/assessment-form";
import { useCreateAssessment } from "@/lib/hooks/use-assessments";
import { ApiError } from "@/lib/api-client";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { AssessmentInput } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const BLANK: AssessmentInput = {
  name: "", description: null, instructions: null, category_id: null, skill_ids: [], cert_template_id: null,
  passing_marks: 0, duration_minutes: null, max_attempts: 1, negative_marking: false, negative_marks_per_wrong: 0,
  shuffle_questions: false, result_visibility: "immediate", allow_answer_review: true, multi_attempt_rule: "highest",
  questions: [],
};

/** Create Assessment — its own page (mirrors courses/add/page.tsx),
 * reached from the "New Assessment" button on the Assessments list
 * page, not from a nav tab (LEARNING_MANAGEMENT_TABS has no entry
 * pointing here — the org admin explicitly asked for a real page
 * instead of a popup/dialog here, but also for the create flow to stay
 * out of the top-level tab bar; those aren't in tension, since a row's
 * own drill-down detail page — assessments/[id].tsx — already reaches
 * a second level without being a tab either).
 * Reuses the same AssessmentForm the detail page's Builder tab uses
 * (AssessmentCreate/AssessmentUpdate share an identical shape — see
 * schemas/assessment.py). Redirects into the new assessment's own
 * detail page on success, same as Add Course redirecting into
 * courses/[id] — assignments/attempts only make sense once it exists. */
export default function AddAssessmentPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const router = useRouter();
  const create = useCreateAssessment();
  const str = useStr();
  const pageTitle = useUIString("nav.assessments_add");

  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />

      <div className="max-w-3xl">
        <AssessmentForm
          initial={BLANK}
          assessmentId={null}
          saving={create.isPending}
          saveLabel={str("admin_assessments.create_button")}
          savingLabel={str("admin_assessments.creating")}
          error={create.isError ? (create.error instanceof ApiError ? create.error.message : str("admin_assessments.create_error")) : null}
          str={str}
          onSave={(body) => create.mutate(body, { onSuccess: (a) => router.push(`/${orgSlug}/assessments/${a.id}`) })}
          onCancel={() => router.push(`/${orgSlug}/assessments`)}
        />
      </div>
    </div>
  );
}
