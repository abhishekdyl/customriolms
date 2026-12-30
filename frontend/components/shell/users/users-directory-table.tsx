"use client";
import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { UserProfileDialog } from "@/components/shell/users/user-profile-dialog";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useUsers } from "@/lib/hooks/use-users";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { hasCapability } from "@/lib/capabilities";
import { roleLabelKey } from "@/components/shell/users/role-options";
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

/** All Users — a plain, read-only roster (was the left-most columns of
 * the old single Users & Access table). Role/team reassignment, suspend
 * and remove moved to their own "User Access Management" page
 * (user-access-table.tsx) — this page is just "who's in the org",
 * searchable by name/email, with a "View profile" action to open the
 * same UserProfileDialog every other users page uses. */
export function UsersDirectoryTable() {
  const { data: org } = useMyOrg();
  const { data: users, isLoading } = useUsers();
  const { data: me } = useCurrentUser();
  const canEditProfile = hasCapability(me, "users.manage_profile");
  const canLoginAs = hasCapability(me, "users.login_as");
  const allUsersLabel = useUIString("users.all_users_label");
  const activeLabel = useUIString("users.active_label");
  const str = useStr();
  const [search, setSearch] = useState("");
  const [profileUserId, setProfileUserId] = useState<string | null>(null);

  const activeCount = users?.filter((u) => u.status !== "suspended" && u.status !== "deactivated").length ?? 0;
  const seatLimit = org?.user_limit ?? 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users ?? [];
    return (users ?? []).filter((u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [users, search]);

  return (
    <div>
      {/* Seat usage banner — same read as every other users page so the
       * limit is visible wherever you're looking at the roster. */}
      <div className={`mb-5 flex items-center gap-3 rounded-lg border px-4 py-3 ${seatLimit > 0 && activeCount >= seatLimit ? "border-danger bg-danger-soft" : "border-line bg-surface"}`}>
        <ShieldCheck className="h-4 w-4 flex-shrink-0 text-ink-soft" />
        <div className="flex-1">
          <div className="text-[13px] font-medium text-ink">{str("users_admin.seats_used", { active: activeCount, limit: seatLimit })}</div>
        </div>
      </div>

      <div className="mb-4">
        <Input placeholder={str("users_admin.search_users_placeholder")} value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
      </div>

      <div className="rounded-xl border border-line bg-surface">
        <div className="border-b border-line-soft px-5 py-3.5">
          <span className="font-head text-[14.5px] text-ink">{allUsersLabel} ({filtered.length}) · {activeCount} {activeLabel}</span>
        </div>

        {isLoading && <p className="p-5 text-sm text-ink-faint">{str("users_admin.loading_users")}</p>}

        {!isLoading && (
          <table className="w-full text-sm">
            <thead>
              <tr>
                {[str("users_admin.col_name"), str("users_admin.col_team"), str("users_admin.col_role"), str("users_admin.col_progress")].map((h) => (
                  <th key={h} className="border-b border-line-soft px-5 py-2.5 text-left text-[11.5px] font-medium text-ink-faint">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((u: AppUser) => {
                const suspended = u.status === "suspended";
                const pending = u.status === "invited";
                return (
                  <tr key={u.id} style={{ opacity: suspended ? 0.6 : 1 }}>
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
                    <td className="border-b border-line-soft px-5 py-3 text-ink-soft">
                      {u.role === "custom" ? (u.custom_role_name ?? str("role.custom")) : str(roleLabelKey[u.role])}
                    </td>
                    <td className="border-b border-line-soft px-5 py-3 text-xs text-ink-faint" title={str("users_admin.progress_not_built_tooltip")}>—</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && !isLoading && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-[12.5px] text-ink-faint">{str("users_admin.no_users_match_search")}</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      <UserProfileDialog userId={profileUserId} canEdit={canEditProfile} canLoginAs={canLoginAs} onClose={() => setProfileUserId(null)} />
    </div>
  );
}
