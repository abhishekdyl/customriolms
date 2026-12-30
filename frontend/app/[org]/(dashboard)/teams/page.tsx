"use client";
import { use, useState } from "react";
import { Plus, Pencil, Trash2, Users as UsersIcon, ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { useTeams, useCreateTeam, useRenameTeam, useDeleteTeam } from "@/lib/hooks/use-teams";
import { useUsers, useUpdateTeamMembership } from "@/lib/hooks/use-users";
import { PickUsersChecklist } from "@/components/shell/pick-users";
import { Field } from "@/components/shell/form-field";
import { friendlyError, toastErrorMessage } from "@/lib/toast";
import type { AppUser } from "@/lib/types";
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

/** A learner can be a member of 2+ teams at once — team_ids is the real,
 * possibly-several membership list; team_id (singular) is just their
 * primary. Falls back to the singular field for any cached response
 * from before team_ids existed. */
function isMemberOf(u: AppUser, teamId: string): boolean {
  return (u.team_ids ?? (u.team_id ? [u.team_id] : [])).includes(teamId);
}

/**
 * Expanding a team row shows its actual members (filtered client-side
 * from the same org-wide useUsers() list the Users & Access page and
 * the Team Lead's own "My Team" dashboard already fetch — by team_id,
 * not by name, since team names aren't guaranteed unique) plus controls
 * to assign existing org users into this team or remove them from it.
 * Adding is checkbox-select only (PickUsersChecklist, with its own
 * search box) — a single-user dropdown next to it would just be a
 * second way to do the exact same thing with one box checked, so there
 * isn't one. Removing stays a quick single click per row, or select
 * several and use the bulk bar — both call useUpdateTeamMembership
 * (PATCH /users/team-membership), which only touches THIS team's
 * membership — a learner in 2+ teams keeps their other ones untouched.
 */
function TeamMembers({ teamId }: { teamId: string }) {
  const str = useStr();
  const { data: users, isLoading } = useUsers();
  const updateMembership = useUpdateTeamMembership();
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);

  if (isLoading) return <p className="px-4 pb-3 text-xs text-ink-faint">{str("teams.loading_members")}</p>;

  const members = (users ?? []).filter((u) => isMemberOf(u, teamId));
  const candidates = (users ?? []).filter((u) => !isMemberOf(u, teamId));

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const removeSelected = () => {
    // Failures surface via the global toast (app/providers.tsx) — no
    // need for a per-call onError here too.
    updateMembership.mutate(
      { user_ids: selectedMembers, team_id: teamId, action: "remove" },
      { onSuccess: () => setSelectedMembers([]) },
    );
  };
  const addSelected = () => {
    updateMembership.mutate(
      { user_ids: selectedCandidates, team_id: teamId, action: "add" },
      { onSuccess: () => setSelectedCandidates([]) },
    );
  };

  return (
    <div className="border-t border-line-soft px-4 py-3">
      {members.length === 0 ? (
        <p className="mb-2 text-xs text-ink-faint">{str("teams.no_members")}</p>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] text-ink-faint">
              {selectedMembers.length > 0 ? str("teams.members_selected", { count: selectedMembers.length }) : str("teams.members_label")}
            </span>
            {selectedMembers.length > 0 && (
              <Button size="sm" variant="secondary" disabled={updateMembership.isPending} onClick={removeSelected}>
                {updateMembership.isPending ? str("teams.removing") : str("teams.remove_selected", { count: selectedMembers.length })}
              </Button>
            )}
          </div>
          <div className="mb-3 flex flex-col gap-1.5">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-md bg-bg px-2.5 py-1.5">
                <label className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(m.id)}
                    onChange={() => toggle(selectedMembers, setSelectedMembers, m.id)}
                    className="h-3.5 w-3.5 rounded border-line shrink-0"
                  />
                  <span className="truncate text-[12.5px] text-ink">{m.full_name}</span>
                  <span className="truncate text-[11px] text-ink-faint">{m.email}</span>
                </label>
                <button
                  title={str("teams.remove_from_team_tooltip")}
                  onClick={() => updateMembership.mutate({ user_ids: [m.id], team_id: teamId, action: "remove" })}
                  disabled={updateMembership.isPending}
                  className="shrink-0 text-ink-faint hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] text-ink-faint">{str("teams.add_to_team")}</span>
          {selectedCandidates.length > 0 && (
            <Button size="sm" disabled={updateMembership.isPending} onClick={addSelected}>
              {updateMembership.isPending ? str("teams.adding") : str("teams.add_selected", { count: selectedCandidates.length })}
            </Button>
          )}
        </div>
        <PickUsersChecklist
          candidates={candidates}
          selected={selectedCandidates}
          onToggle={(id) => toggle(selectedCandidates, setSelectedCandidates, id)}
        />
      </div>
    </div>
  );
}

export default function TeamsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const str = useStr();
  const { data: teams, isLoading, isError } = useTeams();
  const pageTitle = useUIString("nav.teams");
  const createTeam = useCreateTeam();
  const renameTeam = useRenameTeam();
  const deleteTeam = useDeleteTeam();
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toastErrorMessage(str("teams.enter_name_error"));
      return;
    }
    createTeam.mutate(
      { name: newName.trim(), description: newDescription.trim() || null },
      { onSuccess: () => { setNewName(""); setNewDescription(""); } },
    );
  };

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
      </div>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />

      <form onSubmit={submitCreate} className="mb-6 rounded-[10px] border border-line bg-surface p-4">
        <Field label={str("teams.new_team_placeholder")}>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} className="max-w-sm" />
        </Field>
        <div className="mt-3">
          <Field label={str("teams.description_placeholder")}>
            <Textarea rows={2} value={newDescription} onChange={(e) => setNewDescription(e.target.value)} />
          </Field>
        </div>
        <div className="mt-3 flex justify-end">
          <Button type="submit" disabled={createTeam.isPending}>
            <Plus className="h-4 w-4" /> {createTeam.isPending ? str("teams.adding") : str("teams.add_team")}
          </Button>
        </div>
        {/* A failed create ALSO shows a toast (app/providers.tsx's global
            mutation onError) — this inline line is just the extra context
            of staying right next to the form that caused it. */}
        {createTeam.isError && (
          <p className="mt-2 text-xs text-danger">{friendlyError(createTeam.error, "Couldn't create the team — try again.")}</p>
        )}
      </form>

      {isLoading && <p className="text-sm text-ink-faint">{str("teams.loading")}</p>}
      {isError && <p className="text-sm text-danger">{str("teams.load_error")}</p>}

      <div className="flex flex-col gap-2">
        {teams?.map((team) => {
          const expanded = expandedId === team.id;
          if (editingId === team.id) {
            return (
              <div key={team.id} className="rounded-[10px] border-[1.5px] border-primary bg-surface p-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft">
                    <UsersIcon className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1">
                    <Field label={str("teams.new_team_placeholder")}>
                      <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="max-w-sm" autoFocus />
                    </Field>
                    <div className="mt-3">
                      <Field label={str("teams.description_placeholder")}>
                        <Textarea rows={2} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
                      </Field>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 pl-12">
                  <Button
                    size="sm"
                    disabled={renameTeam.isPending}
                    onClick={() => {
                      if (!editValue.trim()) {
                        toastErrorMessage(str("teams.enter_name_error"));
                        return;
                      }
                      renameTeam.mutate(
                        { id: team.id, name: editValue.trim(), description: editDescription.trim() || null },
                        { onSuccess: () => setEditingId(null) },
                      );
                    }}
                  >
                    {renameTeam.isPending ? str("teams.saving") : str("teams.save")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>{str("teams.cancel")}</Button>
                </div>
                {renameTeam.isError && (
                  <p className="mt-2 pl-12 text-xs text-danger">{friendlyError(renameTeam.error, str("teams.rename_error"))}</p>
                )}
              </div>
            );
          }
          return (
            <div key={team.id} className="rounded-lg border border-line bg-surface transition-colors hover:border-line-soft">
              <div className="flex items-center gap-3 p-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
                  <UsersIcon className="h-4 w-4 text-primary" />
                </div>
                <button
                  className="flex flex-1 items-center justify-between text-left"
                  onClick={() => setExpandedId(expanded ? null : team.id)}
                >
                  <div>
                    <div className="text-sm font-medium text-ink">{team.name}</div>
                    {team.description && <div className="text-xs leading-relaxed text-ink-faint">{team.description}</div>}
                    <div className="mt-0.5 text-xs text-ink-faint">{str("teams.member_count_suffix", { count: team.member_count })}</div>
                  </div>
                  {expanded ? <ChevronUp className="h-4 w-4 text-ink-faint" /> : <ChevronDown className="h-4 w-4 text-ink-faint" />}
                </button>
                <Button size="icon" variant="ghost" onClick={() => { setEditingId(team.id); setEditValue(team.name); setEditDescription(team.description ?? ""); }}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={deleteTeam.isPending}
                  onClick={() => {
                    if (confirm(str("teams.delete_confirm", { name: team.name }))) {
                      deleteTeam.mutate(team.id);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </div>
              {deleteTeam.isError && deleteTeam.variables === team.id && (
                <p className="px-4 pb-3 text-xs text-danger">{friendlyError(deleteTeam.error, str("teams.delete_error"))}</p>
              )}
              {expanded && editingId !== team.id && <TeamMembers teamId={team.id} />}
            </div>
          );
        })}
        {teams?.length === 0 && <p className="text-sm text-ink-faint">{str("teams.no_teams")}</p>}
      </div>
    </div>
  );
}
