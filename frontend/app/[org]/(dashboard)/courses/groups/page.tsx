"use client";
import { useState } from "react";
import { useCourses, useEnrolledLearners } from "@/lib/hooks/use-courses";
import { GroupsPanel } from "@/components/shell/courses/groups-panel";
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

/** Standalone "Groups / cohorts" page, reached from the sidebar's
 * Courses submenu (see components/shell/sidebar.tsx's COURSES_SUBMENU).
 * A group only ever exists inside one specific course (CourseGroup's own
 * docstring), so this page is just a course picker placed in front of
 * the exact same GroupsPanel that also lives inline on that course's own
 * "More" tab — nothing here duplicates that component's own logic,
 * state or API calls. */
export default function CourseGroupsPage() {
  const str = useStr();
  const pageTitle = useUIString("nav.courses_groups");
  const { data: courses, isLoading } = useCourses();
  const [courseId, setCourseId] = useState("");
  const { data: enrolled } = useEnrolledLearners(courseId);

  return (
    <div className="max-w-[640px] p-5 md:p-8">
      <h1 className="mb-1 font-head text-xl text-ink">{pageTitle}</h1>
      <p className="mb-6 text-[12.5px] text-ink-faint">{str("course.groups_page_desc")}</p>

      <div className="mb-5">
        <p className="mb-1.5 text-[11.5px] text-ink-soft">{str("course.groups_page_picker_label")}</p>
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm outline-none focus-visible:border-primary"
        >
          <option value="">{str("course.groups_page_picker_placeholder")}</option>
          {courses?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        {isLoading && <p className="mt-1.5 text-xs text-ink-faint">{str("common.loading")}</p>}
      </div>

      {courseId && <GroupsPanel courseId={courseId} enrolled={enrolled ?? []} />}
    </div>
  );
}
