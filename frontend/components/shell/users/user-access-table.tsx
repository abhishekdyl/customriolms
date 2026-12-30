"use client";
import { useState } from "react";
import { ShieldCheck, ShieldQuestion, UserMinus, Check, X, UserCog, Users as UsersIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { UserProfileDialog } from "@/components/shell/users/user-profile-dialog";
import { ManagedTeamsDialog } from "@/components/shell/users/managed-teams-dialog";
import { RoleOptions, encodeRoleValue, decodeRoleValue } from "@/components/shell/users/role-options";
import { useMyOrg, useUpdateMyOrg } from "@/lib/hooks/use-orgs";
import { useTeams } from "@/lib/hooks/use-teams";
import { useCustomRoles } from "@/lib/hooks/use-custom-roles";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { useUsers, useChangeRole, useChangeTeam, useUpdateUserStatus, useRemoveUser } from "@/lib/hooks/use-users";
import { hasCapability } from "@/lib/capabilities";
import { toastSuccess } from "@/lib/toast";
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

/** User Access Management — its own page now (was the right-most
 * columns + bulk-action bar of the old single Users & Access table,
 * plus the Allowed Domains card which is also an access-control policy,
 * not a roster concern). Who can see the roster at all (Allowed email
 * domains), and what role/team/status each existing user has: per-row
 * edits (role dropdown + Save, suspend/approve/remove, managed-teams
 * for a Team Lead), plus the same actions in bulk over a selection.
 * See users-directory-table.tsx for the separate, read-only "All
 * Users" roster this was split from. */
export function UserAccessTable() {
  const { data: org } = useMyOrg();
  const { data: teams } = useTeams();
  const { data: users, isLoading } = useUsers();
  const { data: customRoles } = useCustomRoles();
  const { data: me } = useCurrentUser();
  const canEditProfile = hasCapability(me, "users.manage_profile");
  const canLoginAs = hasCapability(me, "users.login_as");
  const canManageDomains = hasCapability(me, "org_settings.manage");
  const str = useStr();
  const updateOrg = useUpdateMyOrg();
  const changeRole = useChangeRole();
  const changeTeam = useChangeTeam();
  const updateStatus = useUpdateUserStatus();
  const remove = useRemoveUser();

  const [domainsDraft, setDomainsDraft] = useState<string | null>(null);
  const domainsValue = domainsDraft ?? (org?.allowed_domains.join(", ") ?? "");
  const domainsDirty = domainsDraft !== null && domainsDraft !== (org?.allowed_domains.join(", ") ?? "");
  const domainRestricted = (org?.allowed_domains?.length ?? 0) > 0;

  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [managedTeamsUserId, setManagedTeamsUserId] = useState<string | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTeamId, setBulkTeamId] = useState("");
  const [bulkRole, setBulkRole] = useState<string>("");
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleAll = () => setSelected(selected.length === (users?.length ?? 0) ? [] : (users?.map((u) => u.id) ?? []));
  const clearSelection = () => {
    setSelected([]);
    setBulkTeamId("");
    setBulkRole("");
    setConfirmBulkRemove(false);
  };

  const reportFailures = (results: PromiseSettledResult<unknown>[], action: string) => {
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) alert(str("users_admin.bulk_action_failed", { action, failed, total: results.length }));
  };

  const applyBulkTeam = async () => {
    if (!bulkTeamId) return;
    // "__none__" is a sentinel for the "No team" option below — a plain
    // empty string already means "nothing picked yet" (the disabled
    // placeholder option), so unassigning needs its own distinct value
    // to still pass the `if (!bulkTeamId) return` guard above.
    const team_id = bulkTeamId === "__none__" ? null : bulkTeamId;
    const results = await Promise.allSettled(selected.map((id) => changeTeam.mutateAsync({ id, team_id })));
    reportFailures(results, str("users_admin.action_move_to_team"));
    clearSelection();
  };
  const applyBulkRole = async () => {
    if (!bulkRole) return;
    const { role, custom_role_id } = decodeRoleValue(bulkRole);
    const results = await Promise.allSettled(selected.map((id) => changeRole.mutateAsync({ id, role, custom_role_id })));
    reportFailures(results, str("users_admin.action_change_role"));
    clearSelection();
  };
  const applyBulkSuspend = async () => {
    const results = await Promise.allSettled(selected.map((id) => updateStatus.mutateAsync({ id, status: "suspended" })));
    reportFailures(results, str("users_admin.action_suspend"));
    clearSelection();
  };
  const applyBulkRemove = async () => {
    const results = await Promise.allSettled(selected.map((id) => remove.mutateAsync(id)));
    reportFailures(results, str("users_admin.action_remove"));
    clearSelection();
  };

  return (
    <div>
      {/* Allowed email domains */}
      <div className="mb-5 max-w-md rounded-lg border border-line bg-surface px-4 py-3.5">
        <div className="mb-1.5 flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          <span className="text-[12.5px] font-medium text-ink">{str("users_admin.allowed_domains_title")}</span>
        </div>
        {canManageDomains ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder={str("users_admin.domains_placeholder")}
                value={domainsValue}
                onChange={(e) => setDomainsDraft(e.target.value)}
                className="max-w-md flex-1"
              />
              {domainsDirty && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={updateOrg.isPending}
                    onClick={() =>
                      updateOrg.mutate(
                        { allowed_domains: domainsValue.split(",").map((d) => d.trim()).filter(Boolean) },
                        { onSuccess: () => { setDomainsDraft(null); toastSuccess(str("users_admin.domains_updated_toast")); } }
                      )
                    }
                  >
                    {updateOrg.isPending ? str("common.saving") : str("common.save")}
                  </Button>
                  <button type="button" onClick={() => setDomainsDraft(null)} className="text-[11.5px] text-ink-faint">
                    {str("users_admin.cancel")}
                  </button>
                </div>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-ink-faint">
              {str("users_admin.domains_hint")}
            </p>
          </>
        ) : domainRestricted ? (
          <span className="text-[12.5px] text-ink-faint">
            {str("users_admin.domains_restricted", { domains: org!.allowed_domains.map((d) => `@${d}`).join(", ") })}
          </span>
        ) : (
          <span className="text-[12.5px] text-ink-faint">{str("users_admin.domains_unrestricted")}</span>
        )}
      </div>

      {/* Bulk action bar */}
      {selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-ink px-4 py-3">
          <span className="text-[12.5px] font-semibold text-white">{str("users_admin.selected_count", { count: selected.length })}</span>

          <select
            value={bulkTeamId}
            onChange={(e) => setBulkTeamId(e.target.value)}
            className="rounded-md border-none bg-white/10 px-2 py-1.5 text-xs text-white"
          >
            <option value="">{str("users_admin.move_to_team_placeholder")}</option>
            <option value="__none__" className="text-ink">{str("users_admin.no_team_unassign")}</option>
            {teams?.map((t) => (
              <option key={t.id} value={t.id} className="text-ink">{t.name}</option>
            ))}
          </select>
          <button onClick={applyBulkTeam} disabled={!bulkTeamId} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white disabled:bg-white/10 disabled:text-white/40">
            {str("users_admin.apply")}
          </button>

          <div className="h-5 w-px bg-white/15" />

          <select
            value={bulkRole}
            onChange={(e) => setBulkRole(e.target.value)}
            className="rounded-md border-none bg-white/10 px-2 py-1.5 text-xs text-white"
          >
            <option value="">{str("users_admin.change_role_placeholder")}</option>
            <RoleOptions customRoles={customRoles} />
          </select>
          <button onClick={applyBulkRole} disabled={!bulkRole} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white disabled:bg-white/10 disabled:text-white/40">
            {str("users_admin.apply")}
          </button>

          <div className="h-5 w-px bg-white/15" />

          <button onClick={applyBulkSuspend} className="flex items-center gap-1.5 px-3 py-1.5">
            <ShieldQuestion className="h-3.5 w-3.5" style={{ color: "#FFC98A" }} />
            <span className="text-xs font-medium" style={{ color: "#FFC98A" }}>{str("users_admin.suspend_selected")}</span>
          </button>

          <div className="h-5 w-px bg-white/15" />

          {confirmBulkRemove ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-white">{str("users_admin.remove_users_confirm", { count: selected.length })}</span>
              <button onClick={applyBulkRemove} className="rounded-md bg-danger px-3 py-1.5 text-xs font-medium text-white">{str("users_admin.confirm")}</button>
              <button onClick={() => setConfirmBulkRemove(false)} className="text-xs text-white/60">{str("users_admin.cancel")}</button>
            </div>
          ) : (
            <button onClick={() => setConfirmBulkRemove(true)} className="flex items-center gap-1.5 px-3 py-1.5">
              <UserMinus className="h-3.5 w-3.5" style={{ color: "#FF8FA3" }} />
              <span className="text-xs font-medium" style={{ color: "#FF8FA3" }}>{str("users_admin.remove_selected")}</span>
            </button>
          )}

          <button onClick={clearSelection} className="ml-auto text-xs text-white/60">{str("users_admin.clear")}</button>
        </div>
      )}

      {/* Users table (editable) */}
      <div className="rounded-xl border border-line bg-surface">
        {isLoading && <p className="p-5 text-sm text-ink-faint">{str("users_admin.loading_users")}</p>}

        {!isLoading && (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="w-9 border-b border-line-soft px-5 py-2.5">
                  <button
                    onClick={toggleAll}
                    className={`flex h-4 w-4 items-center justify-center rounded ${selected.length > 0 && selected.length === users?.length ? "bg-primary" : "border border-line"}`}
                  >
                    {selected.length > 0 && selected.length === users?.length && <Check className="h-2.5 w-2.5 text-white" />}
                  </button>
                </th>
                {[str("users_admin.col_name"), str("users_admin.col_team"), str("users_admin.col_role"), str("users_admin.col_actions")].map((h) => (
                  <th key={h} className="border-b border-line-soft px-5 py-2.5 text-left text-[11.5px] font-medium text-ink-faint">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users?.map((u: AppUser) => {
                const suspended = u.status === "suspended";
                const pending = u.status === "invited";
                const isSelf = false; // backend enforces the real check; this just avoids an obviously-broken row for now
                return (
                  <tr key={u.id} className={selected.includes(u.id) ? "bg-primary-soft" : ""} style={{ opacity: suspended ? 0.6 : 1 }}>
                    <td className="border-b border-line-soft px-5 py-3">
                      <button
                        onClick={() => toggle(u.id)}
                        className={`flex h-4 w-4 items-center justify-center rounded ${selected.includes(u.id) ? "bg-primary" : "border border-line"}`}
                      >
                        {selected.includes(u.id) && <Check className="h-2.5 w-2.5 text-white" />}
                      </button>
                    </td>
                    <td className="border-b border-line-soft px-5 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setProfileUserId(u.id)}
                          className="font-medium text-ink underline-offset-2 hover:text-primary hover:underline"
                          title={canEditProfile ? str("users_admin.view_edit_profile_tooltip") : str("users_admin.view_profile_tooltip")}
                        >
                          {u.full_name}
                        </button>
                        {suspended && <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[10px] text-amber">{str("users_admin.suspended_badge")}</span>}
                        {pending && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] text-primary">{str("users_admin.pending_badge")}</span>}
                      </div>
                      <div className="text-[11.5px] text-ink-faint">{u.email}</div>
                    </td>
                    <td className="border-b border-line-soft px-5 py-3 text-ink-soft">{u.team_name ?? "—"}</td>
                    <td className="border-b border-line-soft px-5 py-3">
                      {(() => {
                        const currentEncoded = encodeRoleValue(u.role, u.custom_role_id);
                        const draftRole = roleDrafts[u.id] ?? currentEncoded;
                        const dirty = draftRole !== currentEncoded;
                        return (
                          <div className="flex flex-col gap-1">
                            <select
                              value={draftRole}
                              disabled={isSelf}
                              onChange={(e) => setRoleDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                              className="rounded-md border border-line px-2 py-1 text-xs text-ink"
                            >
                              <RoleOptions customRoles={customRoles} />
                            </select>
                            {u.role === "custom" && !roleDrafts[u.id] && (
                              <span className="text-[10.5px] text-ink-faint">{u.custom_role_name ?? str("role.custom")}</span>
                            )}
                            {dirty && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => setRoleDrafts((prev) => { const next = { ...prev }; delete next[u.id]; return next; })}
                                  disabled={savingRoleId === u.id}
                                  className="text-[10.5px] text-ink-faint"
                                >
                                  {str("users_admin.cancel")}
                                </button>
                                <button
                                  onClick={() => {
                                    setSavingRoleId(u.id);
                                    const { role, custom_role_id } = decodeRoleValue(draftRole);
                                    changeRole.mutate(
                                      { id: u.id, role, custom_role_id },
                                      {
                                        onSuccess: () => setRoleDrafts((prev) => { const next = { ...prev }; delete next[u.id]; return next; }),
                                        onSettled: () => setSavingRoleId(null),
                                      },
                                    );
                                  }}
                                  disabled={savingRoleId === u.id}
                                  className="text-[10.5px] font-medium text-primary"
                                >
                                  {savingRoleId === u.id ? str("common.saving") : str("common.save")}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="border-b border-line-soft px-5 py-3">
                      {confirmDeleteId === u.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-ink-soft">{pending ? str("users_admin.reject_question") : str("users_admin.remove_question")}</span>
                          <button onClick={() => { remove.mutate(u.id); setConfirmDeleteId(null); }} className="text-danger"><Check className="h-3.5 w-3.5" /></button>
                          <button onClick={() => setConfirmDeleteId(null)} className="text-ink-faint"><X className="h-3.5 w-3.5" /></button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button title={str("users_admin.view_edit_profile_tooltip")} onClick={() => setProfileUserId(u.id)}>
                            <UserCog className="h-3.5 w-3.5 text-ink-soft" />
                          </button>
                          {u.role === "team_lead" && (
                            <button title={str("users_admin.managed_teams_tooltip")} onClick={() => setManagedTeamsUserId(u.id)}>
                              <UsersIcon className="h-3.5 w-3.5 text-ink-soft" />
                            </button>
                          )}
                          {pending ? (
                            <button title={str("users_admin.approve_tooltip")} onClick={() => updateStatus.mutate({ id: u.id, status: "active" })}>
                              <ShieldCheck className="h-3.5 w-3.5 text-success" />
                            </button>
                          ) : (
                            <button
                              title={suspended ? str("users_admin.reactivate_tooltip") : str("users_admin.suspend_tooltip")}
                              onClick={() => updateStatus.mutate({ id: u.id, status: suspended ? "active" : "suspended" })}
                            >
                              <ShieldQuestion className="h-3.5 w-3.5 text-amber" />
                            </button>
                          )}
                          <button title={pending ? str("users_admin.reject_tooltip") : str("users_admin.remove_tooltip")} onClick={() => setConfirmDeleteId(u.id)}>
                            <UserMinus className="h-3.5 w-3.5 text-danger" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <UserProfileDialog userId={profileUserId} canEdit={canEditProfile} canLoginAs={canLoginAs} onClose={() => setProfileUserId(null)} />
      {managedTeamsUserId && (() => {
        const u = users?.find((x) => x.id === managedTeamsUserId);
        return u ? <ManagedTeamsDialog user={u} onClose={() => setManagedTeamsUserId(null)} /> : null;
      })()}
    </div>
  );
}
