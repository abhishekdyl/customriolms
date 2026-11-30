"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, Users as UsersIcon, ChevronDown, ChevronUp, X, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeams, useCreateTeam, useRenameTeam, useDeleteTeam } from "@/lib/hooks/use-teams";
import { useUsers, useChangeTeam } from "@/lib/hooks/use-users";
import { ApiError } from "@/lib/api-client";

function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

/**
 * Expanding a team row shows its actual members (filtered client-side
 * from the same org-wide useUsers() list the Users & Access page and
 * the Team Lead's own "My Team" dashboard already fetch — by team_id,
 * not by name, since team names aren't guaranteed unique) plus controls
 * to assign an existing org user into this team or remove one from it.
 * Both just call useChangeTeam — the same mutation the Users page's
 * bulk "Move to team" bar uses — there was previously no UI anywhere on
 * this page to call it at all, which is why assign/unassign looked
 * broken: the capability existed end-to-end, nothing on this page
 * exposed it.
 */
function TeamMembers({ teamId }: { teamId: string }) {
  const { data: users, isLoading } = useUsers();
  const changeTeam = useChangeTeam();
  const [addingId, setAddingId] = useState("");

  if (isLoading) return <p className="px-4 pb-3 text-xs text-ink-faint">Loading members…</p>;

  const members = (users ?? []).filter((u) => u.team_id === teamId);
  const candidates = (users ?? []).filter((u) => u.team_id !== teamId);

  return (
    <div className="border-t border-line-soft px-4 py-3">
      {members.length === 0 ? (
        <p className="mb-2 text-xs text-ink-faint">No members yet.</p>
      ) : (
        <div className="mb-3 flex flex-col gap-1.5">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-md bg-bg px-2.5 py-1.5">
              <div>
                <span className="text-[12.5px] text-ink">{m.full_name}</span>
                <span className="ml-2 text-[11px] text-ink-faint">{m.email}</span>
              </div>
              <button
                title="Remove from team"
                onClick={() => changeTeam.mutate(
                  { id: m.id, team_id: null },
                  { onError: (e) => alert(errorText(e, "Couldn't remove this member — try again.")) },
                )}
                disabled={changeTeam.isPending}
                className="text-ink-faint hover:text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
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
