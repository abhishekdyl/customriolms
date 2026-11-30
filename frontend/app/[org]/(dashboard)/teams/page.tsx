"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, Users as UsersIcon, ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeams, useCreateTeam, useRenameTeam, useDeleteTeam } from "@/lib/hooks/use-teams";
import { useUsers, useUpdateTeamMembership } from "@/lib/hooks/use-users";
import { PickUsersChecklist } from "@/components/shell/pick-users";
import { ApiError } from "@/lib/api-client";
import type { AppUser } from "@/lib/types";

function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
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
  const { data: users, isLoading } = useUsers();
  const updateMembership = useUpdateTeamMembership();
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);

  if (isLoading) return <p className="px-4 pb-3 text-xs text-ink-faint">Loading members…</p>;

  const members = (users ?? []).filter((u) => isMemberOf(u, teamId));
  const candidates = (users ?? []).filter((u) => !isMemberOf(u, teamId));

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const removeSelected = () => {
    updateMembership.mutate(
      { user_ids: selectedMembers, team_id: teamId, action: "remove" },
      { onSuccess: () => setSelectedMembers([]), onError: (e) => alert(errorText(e, "Couldn't remove the selected members — try again.")) },
    );
  };
  const addSelected = () => {
    updateMembership.mutate(
      { user_ids: selectedCandidates, team_id: teamId, action: "add" },
      { onSuccess: () => setSelectedCandidates([]), onError: (e) => alert(errorText(e, "Couldn't add the selected users — try again.")) },
    );
  };

  return (
    <div className="border-t border-line-soft px-4 py-3">
      {members.length === 0 ? (
        <p className="mb-2 text-xs text-ink-faint">No members yet.</p>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] text-ink-faint">{selectedMembers.length > 0 ? `${selectedMembers.length} selected` : "Members"}</span>
            {selectedMembers.length > 0 && (
              <Button size="sm" variant="secondary" disabled={updateMembership.isPending} onClick={removeSelected}>
                {updateMembership.isPending ? "Removing…" : `Remove ${selectedMembers.length} selected`}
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
                  title="Remove from team"
                  onClick={() => updateMembership.mutate(
                    { user_ids: [m.id], team_id: teamId, action: "remove" },
                    { onError: (e) => alert(errorText(e, "Couldn't remove this member — try again.")) },
                  )}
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
          <span className="text-[11px] text-ink-faint">Add to this team</span>
          {selectedCandidates.length > 0 && (
            <Button size="sm" disabled={updateMembership.isPending} onClick={addSelected}>
              {updateMembership.isPending ? "Adding…" : `Add ${selectedCandidates.length} selected`}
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

export default function TeamsPage() {
  const { data: teams, isLoading, isError } = useTeams();
  const createTeam = useCreateTeam();
  const renameTeam = useRenameTeam();
  const deleteTeam = useDeleteTeam();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createTeam.mutate(newName.trim(), { onSuccess: () => setNewName("") });
  };

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-head text-xl text-ink">Teams</h1>
      </div>

      <form onSubmit={submitCreate} className="flex gap-2">
        <Input placeholder="New team name" value={newName} onChange={(e) => setNewName(e.target.value)} className="max-w-xs" />
        <Button type="submit" disabled={createTeam.isPending}>
          <Plus className="h-4 w-4" /> {createTeam.isPending ? "Adding…" : "Add team"}
        </Button>
      </form>
      {/* Nothing surfaced a failed create/rename/delete before this — the
          button looked like it "did nothing" on an error (a duplicate
          name, a network issue, a stale session), when really the
          mutation had failed silently. */}
      <div className="mb-6 mt-2 min-h-[1em]">
        {createTeam.isError && (
          <p className="text-xs text-danger">{errorText(createTeam.error, "Couldn't create the team — try again.")}</p>
        )}
      </div>

      {isLoading && <p className="text-sm text-ink-faint">Loading teams…</p>}
      {isError && <p className="text-sm text-danger">Couldn&apos;t load teams — is the backend running?</p>}

      <div className="flex flex-col gap-2">
        {teams?.map((team) => {
          const expanded = expandedId === team.id;
          return (
            <div key={team.id} className="rounded-lg border border-line bg-surface">
              <div className="flex items-center gap-3 p-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
                  <UsersIcon className="h-4 w-4 text-primary" />
                </div>
                {editingId === team.id ? (
                  <>
                    <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="max-w-xs" autoFocus />
                    <Button
                      size="sm"
                      disabled={renameTeam.isPending}
                      onClick={() => renameTeam.mutate(
                        { id: team.id, name: editValue },
                        { onSuccess: () => setEditingId(null), onError: (e) => alert(errorText(e, "Couldn't rename the team — try again.")) },
                      )}
                    >
                      {renameTeam.isPending ? "Saving…" : "Save"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                  </>
                ) : (
                  <>
                    <button
                      className="flex flex-1 items-center justify-between text-left"
                      onClick={() => setExpandedId(expanded ? null : team.id)}
                    >
                      <div>
                        <div className="text-sm font-medium text-ink">{team.name}</div>
                        <div className="text-xs text-ink-faint">{team.member_count} members</div>
                      </div>
                      {expanded ? <ChevronUp className="h-4 w-4 text-ink-faint" /> : <ChevronDown className="h-4 w-4 text-ink-faint" />}
                    </button>
                    <Button size="icon" variant="ghost" onClick={() => { setEditingId(team.id); setEditValue(team.name); }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={deleteTeam.isPending}
                      onClick={() => {
                        if (confirm(`Delete "${team.name}"? Members are unassigned, not deleted.`)) {
                          deleteTeam.mutate(team.id, { onError: (e) => alert(errorText(e, "Couldn't delete the team — try again.")) });
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  </>
                )}
              </div>
              {expanded && editingId !== team.id && <TeamMembers teamId={team.id} />}
            </div>
          );
        })}
        {teams?.length === 0 && <p className="text-sm text-ink-faint">No teams yet — add your first one above.</p>}
      </div>
    </div>
  );
}
