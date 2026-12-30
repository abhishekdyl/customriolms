"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useTeams } from "@/lib/hooks/use-teams";
import { useSetManagedTeams } from "@/lib/hooks/use-users";
import { ApiError } from "@/lib/api-client";
import type { AppUser } from "@/lib/types";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

/** Which teams a given Team Lead can see and manage — by default every
 * team in the org (managed_team_ids is null); an Org Admin can narrow
 * that here to an explicit subset, or reset it back to "all". Used from
 * User Access Management's table (the "manage teams" icon on a
 * team_lead row). */
export function ManagedTeamsDialog({ user, onClose }: { user: AppUser; onClose: () => void }) {
  const { data: teams } = useTeams();
  const setManagedTeams = useSetManagedTeams();
  const restricted = user.managed_team_ids != null;
  const [allTeams, setAllTeams] = useState(!restricted);
  const [picked, setPicked] = useState<string[]>(user.managed_team_ids ?? []);
  const str = useStr();

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const save = () => {
    setManagedTeams.mutate(
      { id: user.id, team_ids: allTeams ? null : picked },
      { onSuccess: onClose, onError: (e) => alert(errorText(e, str("users_admin.team_access_error"))) },
    );
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{str("users_admin.managed_teams_title", { name: user.full_name })}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 p-6">
          <p className="text-sm text-ink-faint">
            {str("users_admin.managed_teams_desc")}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setAllTeams(true)}
              className={`rounded-lg border p-3 text-left text-sm ${allTeams ? "border-primary bg-primary-soft text-ink" : "border-line text-ink-soft"}`}
            >
              <div className="font-medium">{str("users_admin.all_teams_default")}</div>
              <div className="text-xs text-ink-faint">{str("users_admin.all_teams_default_hint")}</div>
            </button>
            <button
              type="button"
              onClick={() => setAllTeams(false)}
              className={`rounded-lg border p-3 text-left text-sm ${!allTeams ? "border-primary bg-primary-soft text-ink" : "border-line text-ink-soft"}`}
            >
              <div className="font-medium">{str("users_admin.only_selected_teams")}</div>
              <div className="text-xs text-ink-faint">{str("users_admin.only_selected_teams_hint")}</div>
            </button>
          </div>
          {!allTeams && (
            <div className="flex max-h-[220px] flex-col gap-1 overflow-y-auto rounded-md border border-line-soft p-2">
              {teams?.map((t) => (
                <label key={t.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-bg">
                  <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} className="h-3.5 w-3.5 rounded border-line" />
                  {t.name}
                </label>
              ))}
              {teams?.length === 0 && <p className="px-1.5 py-1 text-xs text-ink-faint">{str("users_admin.no_teams_yet")}</p>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>{str("users_admin.cancel")}</Button>
            <Button type="button" disabled={setManagedTeams.isPending} onClick={save}>
              {setManagedTeams.isPending ? str("common.saving") : str("common.save")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
