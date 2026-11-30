"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, Users as UsersIcon, ChevronDown, ChevronUp, X, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeams, useCreateTeam, useRenameTeam, useDeleteTeam } from "@/lib/hooks/use-teams";
import { useUsers, useChangeTeam, useBulkChangeTeam } from "@/lib/hooks/use-users";
import { ApiError } from "@/lib/api-client";

function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

/**
 * Expanding a team row shows its actual members (filtered client-side
 * from the same org-wide useUsers() list the Users & Access page and
 * the Team Lead's own "My Team" dashboard already fetch — by team_id,
 * not by name, since team names aren't guaranteed unique) plus controls
 * to assign existing org users into this team or remove them from it —
 * one at a time (the dropdown/single-remove, kept for a quick single
 * change) or several at once via the checkboxes + bulk bar below, which
 * both call useBulkChangeTeam (PATCH /users/bulk-team) in one request
 * instead of one PATCH per selected user.
 */
function TeamMembers({ teamId }: { teamId: string }) {
  const { data: users, isLoading } = useUsers();
  const changeTeam = useChangeTeam();
  const bulkChangeTeam = useBulkChangeTeam();
  const [addingId, setAddingId] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);

  if (isLoading) return <p className="px-4 pb-3 text-xs text-ink-faint">Loading members…</p>;

  const members = (users ?? []).filter((u) => u.team_id === teamId);
  const candidates = (users ?? []).filter((u) => u.team_id !== teamId);

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const removeSelected = () => {
    bulkChangeTeam.mutate(
      { user_ids: selectedMembers, team_id: null },
      { onSuccess: () => setSelectedMembers([]), onError: (e) => alert(errorText(e, "Couldn't remove the selected members — try again.")) },
    );
  };
  const addSelected = () => {
    bulkChangeTeam.mutate(
      { user_ids: selectedCandidates, team_id: teamId },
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
              <Button size="sm" variant="secondary" disabled={bulkChangeTeam.isPending} onClick={removeSelected}>
                {bulkChangeTeam.isPending ? "Removing…" : `Remove ${selectedMembers.length} selected`}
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
                  onClick={() => changeTeam.mutate(
                    { id: m.id, team_id: null },
                    { onError: (e) => alert(errorText(e, "Couldn't remove this member — try again.")) },
                  )}
                  disabled={changeTeam.isPending}
                  className="shrink-0 text-ink-faint hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="flex items-center gap-2">
        <select
          value={addingId}
          onChange={(e) => setAddingId(e.target.value)}
          className="h-8 max-w-[260px] flex-1 rounded-md border border-line-soft bg-surface px-2 text-[12.5px]"
        >
          <option value="">Add a user to this team…</option>
          {candidates.map((u) => (
            <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>
          ))}
        </select>
        <Button
          size="sm"
          variant="secondary"
          disabled={!addingId || changeTeam.isPending}
          onClick={() => changeTeam.mutate(
            { id: addingId, team_id: teamId },
            { onSuccess: () => setAddingId(""), onError: (e) => alert(errorText(e, "Couldn't add this member — try again.")) },
          )}
        >
          <UserPlus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      {candidates.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] text-ink-faint">Or select several to add at once</span>
            {selectedCandidates.length > 0 && (
              <Button size="sm" disabled={bulkChangeTeam.isPending} onClick={addSelected}>
                {bulkChangeTeam.isPending ? "Adding…" : `Add ${selectedCandidates.length} selected`}
              </Button>
            )}
          </div>
          <div className="flex max-h-[180px] flex-col gap-1 overflow-y-auto rounded-md border border-line-soft p-1.5">
            {candidates.map((u) => (
              <label key={u.id} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-bg">
                <input
                  type="checkbox"
                  checked={selectedCandidates.includes(u.id)}
                  onChange={() => toggle(selectedCandidates, setSelectedCandidates, u.id)}
                  className="h-3.5 w-3.5 rounded border-line shrink-0"
                />
                <span className="truncate text-[12px] text-ink">{u.full_name}</span>
                <span className="truncate text-[11px] text-ink-faint">{u.email}</span>
              </label>
            ))}
          </div>
        </div>
      )}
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
