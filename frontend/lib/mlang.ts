/**
 * Client-side resolver for Moodle-style {mlang xx}...{mlang} multi-language
 * content, embedded directly in a quiz question's/option's plain `text`
 * field (see backend/app/models/question_bank.py and module.py — no schema
 * change needed, the raw tagged string is just stored and returned as-is;
 * see schemas/question.py's QuestionLearnerOut, which never filters it).
 *
 * Resolution happens here, client-side, rather than on the backend,
 * specifically so switching the language dropdown mid-quiz/mid-video is an
 * instant local re-render — no refetch per switch (see the conversation
 * that designed this: quiz-taking and in-video question popups both need
 * fast language switching).
 *
 * Fallback rule (matches what was verified with the org admin): a question
 * authored with NO {mlang} tags at all is plain legacy/un-tagged text and
 * is shown regardless of the selected language (never hidden) — that's
 * what lets existing content keep working unmodified. A question that DOES
 * use mlang tags but has no block for the selected language falls back to
 * "en" if present, then to its first available block, so something always
 * renders.
 */

import { SUPPORTED_LANGUAGES } from "@/lib/languages";

const MLANG_RE = /\{mlang\s+([a-zA-Z]{2,3})\}([\s\S]*?)\{mlang\}/g;

/** code -> trimmed content, in the order the blocks appeared. Empty map
 * when `raw` has no mlang tags at all (plain/legacy text). */
export function parseMlangBlocks(raw: string): Map<string, string> {
  const blocks = new Map<string, string>();
  for (const m of raw.matchAll(MLANG_RE)) {
    blocks.set(m[1].toLowerCase(), m[2].trim());
  }
  return blocks;
}

/** Resolves raw mlang-tagged (or plain) text for display in `lang`.
 * null/undefined/empty input passes straight through — callers already
 * handle "no text" (e.g. an image-only question) on their own. */
export function resolveMlang(raw: string | null | undefined, lang: string): string | null {
  if (!raw) return raw ?? null;
  const blocks = parseMlangBlocks(raw);
  if (blocks.size === 0) return raw; // plain/legacy text — always shown as-is
  return blocks.get(lang.toLowerCase()) ?? blocks.get("en") ?? blocks.values().next().value ?? raw;
}

/** Every language code this one string's mlang blocks mention — [] for
 * plain/legacy text (it has no language of its own to offer). */
export function mlangLanguagesIn(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return [...parseMlangBlocks(raw).keys()];
}

/** The dropdown's option list for one quiz/in-video-question set: the
 * union of every language any question or option actually tags, plus "en"
 * always available as the guaranteed universal fallback (even if nothing
 * happens to tag "en" explicitly, un-tagged legacy text still reads as
 * English). Order follows SUPPORTED_LANGUAGES so the dropdown is stable
 * and not alphabetically-by-accident. */
export function collectAvailableLanguages(
  questions: { text?: string | null; options?: { text?: string | null }[] }[],
): string[] {
  const found = new Set<string>(["en"]);
  for (const q of questions) {
    for (const code of mlangLanguagesIn(q.text)) found.add(code);
    for (const opt of q.options ?? []) {
      for (const code of mlangLanguagesIn(opt.text)) found.add(code);
    }
  }
  if (found.size <= 1) return []; // only "en" found anywhere = nothing to switch between
  return SUPPORTED_LANGUAGES.map((l) => l.code).filter((code) => found.has(code));
}
