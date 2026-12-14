import type { MyCourse } from "@/lib/types";

export type CourseStatus = "Not started" | "In progress" | "Completed";

// These stay the internal/canonical English values — used for filter
// matching (courseStatus(course) === filter) and as registry keys below,
// never shown to a learner directly. Always render through
// COURSE_FILTER_KEYS/courseStatusLabel so Language Customisation's
// per-language translation actually applies to what's displayed.
export const COURSE_FILTERS = ["All", "In progress", "Completed", "Not started"] as const;
export type CourseFilter = (typeof COURSE_FILTERS)[number];

/** Learner-facing status, derived from progress_pct. */
export function courseStatus(c: Pick<MyCourse, "progress_pct">): CourseStatus {
  if (c.progress_pct >= 100) return "Completed";
  if (c.progress_pct <= 0) return "Not started";
  return "In progress";
}

// Maps each canonical filter/status value to its Language Customisation
// registry key (app/core/ui_strings.py / lib/ui-strings.ts) — see
// courseStatusLabel below for resolving it to display text.
export const COURSE_FILTER_KEYS: Record<CourseFilter, string> = {
  "All": "course_status.all",
  "In progress": "course_status.in_progress",
  "Completed": "course_status.completed",
  "Not started": "course_status.not_started",
};

// Matches the labels in the prototype's moduleTypeLabel.
export const MODULE_TYPE_LABEL = {
  watch: "Watch video",
  read: "Read & acknowledge",
  quiz: "Pass quiz",
  manual: "Manual sign-off",
  scorm: "SCORM package",
} as const;
