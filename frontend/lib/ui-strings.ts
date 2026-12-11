/**
 * Registry of UI strings an org admin can rename per language (Moodle's
 * "Language customisation", pilot scope) — kept in sync with
 * backend/app/core/ui_strings.py (same deliberate duplication as
 * countries.ts/languages.ts). Main nav labels / page headings / buttons /
 * section labels ONLY, never minor copy — see that file's docstring.
 */
export interface UIStringDef {
  key: string;
  section: string;
  default: string;
}

export const UI_STRINGS: UIStringDef[] = [
  { key: "nav.dashboard", section: "Navigation", default: "Dashboard" },
  { key: "nav.courses", section: "Navigation", default: "Courses" },
  { key: "nav.question_banks", section: "Navigation", default: "Question Banks" },
  { key: "learn.tab_modules", section: "Course view", default: "Modules" },
  { key: "learn.tab_quiz", section: "Course view", default: "Quiz" },
  { key: "learn.submit_quiz_button", section: "Course view", default: "Submit quiz" },
  { key: "learn.mark_complete_button", section: "Course view", default: "Mark complete" },
];

export const UI_STRING_DEFAULTS: Record<string, string> = Object.fromEntries(
  UI_STRINGS.map((s) => [s.key, s.default]),
);
