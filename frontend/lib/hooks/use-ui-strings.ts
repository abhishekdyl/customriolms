"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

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
 * since every role's UI reads these labels. "en" is hardcoded for now:
 * this app has no UI-language switcher of its own yet (unlike mlang
 * CONTENT, which is a separate system — see lib/mlang.ts), so every
 * viewer currently gets the org's English-language overrides. Wiring a
 * real per-viewer UI-language preference is follow-up work the pilot
 * deliberately left for later — the `lang` param already works
 * end-to-end on the backend, this is just what the frontend passes today. */
const CURRENT_UI_LANG = "en";

export function useResolvedUIStrings() {
  return useQuery({
    queryKey: ["ui-strings", "resolved", CURRENT_UI_LANG],
    queryFn: () => api.get<Record<string, string>>(`/api/v1/orgs/ui-strings/resolved?lang=${CURRENT_UI_LANG}`),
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
