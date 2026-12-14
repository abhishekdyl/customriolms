"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { DEFAULT_LANGUAGE_CODE } from "@/lib/languages";
import { useCurrentUser } from "@/lib/hooks/use-auth";

export interface UIStringItem {
  key: string;
  section: string;
  default: string;
  value: string;
}

export interface UIStringsEdit {
  lang: string;
  items: UIStringItem[];
}

/** Resolved key -> text for the whole app to render from (see
 * useUIString below) — any authenticated user, not just an org admin,
 * since every role's UI reads these labels. The language is this
 * viewer's own Moodle-style "Preferred language" (User.preferred_language,
 * settable from their profile page — see PreferredLanguageCard), not a
 * hardcoded one: two different org members can each see their own
 * org-admin-set terminology in their own language. Falls back to
 * English (both here, before the user has loaded, and again on the
 * backend, if the user has never set a preference) — same fallback
 * {mlang} CONTENT uses (lib/mlang.ts), though that's a separate system
 * this does not touch. */
export function useResolvedUIStrings() {
  const { data: user } = useCurrentUser();
  const lang = user?.preferred_language || DEFAULT_LANGUAGE_CODE;
  return useQuery({
    queryKey: ["ui-strings", "resolved", lang],
    queryFn: () =>
      api.get<Record<string, string>>(`/api/v1/orgs/ui-strings/resolved?lang=${lang}`).catch((err) => {
        // Every renameable label silently falls back to its English
        // default when this call fails (see useUIString below), which
        // looks exactly like "preferred language isn't working" with no
        // visible error — log it loudly so a failed fetch (most likely:
        // a pending migration on the API server) shows up in the
        // console instead of just quietly reverting to English.
        // eslint-disable-next-line no-console
        console.error(`[ui-strings] failed to resolve strings for lang="${lang}":`, err);
        throw err;
      }),
    staleTime: 5 * 60 * 1000,
  });
}

/** Renders a customisable string: this org's override if the resolved
 * map has loaded and has one, else the registry's hardcoded English
 * default (so the page never flashes blank/undefined while loading). */
export function useUIString(key: string): string {
  const { data } = useResolvedUIStrings();
  return data?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

/** Org Settings' Language Customisation editor — one language at a time. */
export function useOrgUIStrings(lang: string) {
  return useQuery({
    queryKey: ["ui-strings", "edit", lang],
    queryFn: () => api.get<UIStringsEdit>(`/api/v1/orgs/me/ui-strings?lang=${lang}`),
  });
}

export function useUpdateOrgUIStrings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lang, overrides }: { lang: string; overrides: Record<string, string> }) =>
      api.put<UIStringsEdit>("/api/v1/orgs/me/ui-strings", { lang, overrides }),
    onSuccess: (_, { lang }) => {
      qc.invalidateQueries({ queryKey: ["ui-strings", "edit", lang] });
      // Every viewer's rendered labels should reflect the save immediately,
      // not just the editing admin's own next load.
      qc.invalidateQueries({ queryKey: ["ui-strings", "resolved"] });
    },
  });
}
