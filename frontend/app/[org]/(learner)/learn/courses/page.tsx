"use client";

import { useState } from "react";
import { CourseCard } from "@/components/learner/course-card";
import { CatalogList } from "@/components/learner/catalog-list";
import { Topbar } from "@/components/shell/topbar";
import { COURSE_FILTERS, COURSE_FILTER_KEYS, courseStatus, type CourseFilter } from "@/lib/learner-courses";
import { useMyCourses } from "@/lib/hooks/use-my-courses";
import { useUIString, useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { cn } from "@/lib/utils";

export default function MyCoursesPage() {
  const [view, setView] = useState<"mine" | "catalog">("mine");
  const { data: courses, isLoading, isError } = useMyCourses();
  const [filter, setFilter] = useState<CourseFilter>("All");
  const [search, setSearch] = useState("");
  const pageTitle = useUIString("learner_nav.my_courses");
  const tabCatalog = useUIString("learner_courses.tab_catalog");
  const loadError = useUIString("common.load_error");
  const emptyNoCourses = useUIString("learner_courses.empty_no_courses");
  const emptyNothingHere = useUIString("learner_courses.empty_nothing_here");
  const { data: resolvedStrings } = useResolvedUIStrings();
  const str = (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
  const filterLabel = (f: CourseFilter) => str(COURSE_FILTER_KEYS[f]);

  const q = search.trim().toLowerCase();
  // Keep each course's original index so its cover colour stays the same
  // whichever filter is active.
  const shown = (courses ?? [])
    .map((course, index) => ({ course, index }))
    .filter(({ course }) => filter === "All" || courseStatus(course) === filter)
    .filter(({ course }) => !q || course.title.toLowerCase().includes(q) || (course.category_name ?? "").toLowerCase().includes(q));

  return (
    <>
      <Topbar title={pageTitle} search={search} onSearch={setSearch} />

      <div className="mx-auto w-full max-w-[1080px] flex-1 px-4 pb-6 pt-3 md:px-8 md:pt-6">
        <div className="mb-4 flex p-1 bg-line-soft rounded-[10px] w-full md:w-[320px]">
          {([["mine", pageTitle], ["catalog", tabCatalog]] as const).map(([id, label]) => (
            <button
              key={id} type="button" onClick={() => setView(id)}
              className={cn("flex-1 py-2 rounded-lg", view === id && "bg-surface")}
            >
              <span className={cn("text-[12.5px]", view === id ? "text-ink font-semibold" : "text-ink-faint")}>{label}</span>
            </button>
          ))}
        </div>

        {view === "catalog" ? (
          <CatalogList />
        ) : (
        <>
        <div className="mb-4 flex gap-1.5 overflow-x-auto">
          {COURSE_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs",
                filter === f ? "border-ink bg-ink text-white" : "border-line bg-transparent text-ink-soft"
              )}
            >
              {filterLabel(f)}
            </button>
          ))}
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[88px] animate-pulse rounded-[14px] bg-line-soft md:h-[176px]" />
            ))}
          </div>
        )}

        {isError && <p className="text-[13px] text-danger">{loadError}</p>}

        {!isLoading && !isError && (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] md:gap-3">
            {shown.map(({ course, index }) => (
              <CourseCard
                key={course.id}
                course={course}
                index={index}
                subtitle={`${filterLabel(courseStatus(course))} · ${str("course_status.modules_suffix").replace("{count}", String(course.module_count))}`}
                mobileSubtitle={filterLabel(courseStatus(course))}
              />
            ))}
            {shown.length === 0 && (
              <div className="col-span-full py-10 text-center text-[13px] text-ink-faint">
                {(courses ?? []).length === 0 ? emptyNoCourses : emptyNothingHere}
              </div>
            )}
          </div>
        )}
        </>
        )}
      </div>
    </>
  );
}
