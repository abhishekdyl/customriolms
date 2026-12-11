/**
 * Master language list — kept in sync with backend/app/core/languages.py
 * (deliberately duplicated rather than fetched, same reasoning as
 * countries.ts). Codes are real ISO 639-1, not an invented "first two
 * letters" scheme — that invented scheme collides (Marathi and
 * Malayalam would both want "ma"), ISO already assigns each a distinct
 * code (mr / ml), so reusing it sidesteps the problem entirely.
 *
 * "en" is the universal fallback for mlang content (see mlang.ts) and
 * for a module's default_quiz_language, so it's always first.
 */
export interface Language {
  code: string; // ISO 639-1 — the {mlang <code>} tag value
  label: string;
}

export const SUPPORTED_LANGUAGES: Language[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "mr", label: "Marathi" },
  { code: "ml", label: "Malayalam" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "kn", label: "Kannada" },
  { code: "bn", label: "Bengali" },
  { code: "gu", label: "Gujarati" },
  { code: "pa", label: "Punjabi" },
  { code: "ur", label: "Urdu" },
  { code: "or", label: "Odia" },
  { code: "as", label: "Assamese" },
];

export const DEFAULT_LANGUAGE_CODE = "en";

export function languageLabel(code: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code;
}
