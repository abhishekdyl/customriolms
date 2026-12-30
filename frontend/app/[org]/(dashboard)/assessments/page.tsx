"use client";
import { use } from "react";
import { ClipboardList } from "lucide-react";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/** Assessments — a placeholder page for now, by explicit instruction:
 * no backend entity or functionality yet (today a quiz only exists as a
 * module type inside a course's own module editor — see
 * backend/app/models/quiz.py's own stub). This page is just a stub,
 * same idea as the Live Classes page's own "event" framing — the real
 * flow (what an assessment actually is here, independent of a course or
 * not, how it's built) is still being decided and will replace this. */
export default function AssessmentsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.assessments");
  const comingSoon = useUIString("assessments.coming_soon");

  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-surface px-6 py-16 text-center">
        <ClipboardList className="h-6 w-6 text-ink-faint" />
        <p className="max-w-sm text-sm text-ink-faint">{comingSoon}</p>
      </div>
    </div>
  );
}
