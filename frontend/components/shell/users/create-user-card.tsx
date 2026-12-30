"use client";
import { useState, useRef } from "react";
import { QrCode, Smartphone } from "lucide-react";
import { QRCodeSVG } from "@/components/shell/qr-code";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { RoleOptions, decodeRoleValue } from "@/components/shell/users/role-options";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useTeams } from "@/lib/hooks/use-teams";
import { useCustomRoles } from "@/lib/hooks/use-custom-roles";
import { useUsers, useInviteUser } from "@/lib/hooks/use-users";
import { useProfileFields } from "@/lib/hooks/use-profile-fields";
import { ApiError, PLAN_LIMIT_ERROR_CODE } from "@/lib/api-client";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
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

/** Create User — its own page now (was 2 of the 3 "invite tools" tiles
 * on the old single Users & Access page: the single-user form, and the
 * join/install QR codes, both just different ways of getting one more
 * person into the org). Bulk CSV invite moved to its own "Bulk Invite
 * Learners" page (bulk-invite-card.tsx). */
export function CreateUserCard() {
  const { data: org } = useMyOrg();
  const { data: teams } = useTeams();
  const { data: customRoles } = useCustomRoles();
  const { data: users } = useUsers();
  const { data: profileFields } = useProfileFields();
  const invite = useInviteUser();
  const str = useStr();
  const createUserHeading = useUIString("users.create_user_heading");
  const qrScanHeading = useUIString("users.qr_scan_heading");
  const qrInstallHeading = useUIString("users_admin.qr_install_heading");

  const requiredFields = (profileFields ?? []).filter((f) => f.required);

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteTeamId, setInviteTeamId] = useState("");
  const [inviteRoleValue, setInviteRoleValue] = useState<string>("learner");
  const [inviteCustomValues, setInviteCustomValues] = useState<Record<string, string>>({});
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [seatLimitMessage, setSeatLimitMessage] = useState<string | null>(null);
  const [qrMode, setQrMode] = useState<"join" | "install">("join");

  const activeCount = users?.filter((u) => u.status !== "suspended" && u.status !== "deactivated").length ?? 0;
  const seatLimit = org?.user_limit ?? 0;
  const atLimit = seatLimit > 0 && activeCount >= seatLimit;
  const domainRestricted = (org?.allowed_domains?.length ?? 0) > 0;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const joinUrl = org ? `${origin}/register?mode=user&org=${org.slug}` : "";
  const installUrl = `${origin}/install`;

  const missingRequiredField = requiredFields.find((f) => !(inviteCustomValues[f.shortname] ?? "").trim());

  const submitInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim() || atLimit || missingRequiredField) return;
    const { role, custom_role_id } = decodeRoleValue(inviteRoleValue);
    invite.mutate(
      { name: inviteName.trim(), email: inviteEmail.trim(), team_id: inviteTeamId || null, role, custom_role_id, custom_fields: inviteCustomValues },
      {
        onSuccess: () => {
          setInviteName(""); setInviteEmail(""); setInviteTeamId(""); setInviteRoleValue("learner");
          setInviteCustomValues({}); setInviteSuccess(true);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === PLAN_LIMIT_ERROR_CODE) setSeatLimitMessage(err.message);
        },
      }
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {seatLimitMessage && <PlanLimitDialog message={seatLimitMessage} onClose={() => setSeatLimitMessage(null)} />}

      {/* Create one user */}
      <form onSubmit={submitInvite} className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-1 font-head text-sm text-ink">{createUserHeading}</div>
        {domainRestricted && (
          <div className="mb-2.5 text-[11px] text-ink-faint">{str("users_admin.only_domains_allowed", { domains: org!.allowed_domains.map((d) => "@" + d).join(", ") })}</div>
        )}
        <div className="flex flex-col gap-2.5">
          <Input
            placeholder={str("users_admin.full_name_placeholder")}
            value={inviteName}
            disabled={atLimit}
            onChange={(e) => { setInviteName(e.target.value); setInviteSuccess(false); }}
          />
          <Input
            placeholder={str("users_admin.work_email_placeholder")}
            type="email"
            value={inviteEmail}
            disabled={atLimit}
            onChange={(e) => { setInviteEmail(e.target.value); setInviteSuccess(false); }}
          />
          <select
            value={inviteRoleValue}
            onChange={(e) => setInviteRoleValue(e.target.value)}
            disabled={atLimit}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm outline-none disabled:opacity-50"
          >
            <RoleOptions customRoles={customRoles} />
          </select>
          <select
            value={inviteTeamId}
            onChange={(e) => setInviteTeamId(e.target.value)}
            disabled={atLimit}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm outline-none disabled:opacity-50"
          >
            <option value="">{str("users_admin.no_team_option")}</option>
            {teams?.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          {profileFields && profileFields.length > 0 && (
            <div className="flex flex-col gap-2.5 border-t border-line-soft pt-2.5">
              {profileFields.map((f) => (
                <div key={f.id} className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-ink-faint">
                    {f.name} {f.required && <span className="text-danger">*</span>}
                  </label>
                  <CustomFieldInput
                    field={f}
                    value={inviteCustomValues[f.shortname] ?? ""}
                    onChange={(v) => setInviteCustomValues((prev) => ({ ...prev, [f.shortname]: v }))}
                  />
                </div>
              ))}
            </div>
          )}

          <Button
            type="submit"
            disabled={atLimit || !inviteName.trim() || !inviteEmail.trim() || !!missingRequiredField || invite.isPending}
            className="self-start"
          >
            {invite.isPending ? str("users_admin.creating_user") : str("users_admin.create_user_submit")}
          </Button>
          {invite.isError && !(invite.error instanceof ApiError && invite.error.code === PLAN_LIMIT_ERROR_CODE) && (
            <span className="text-[11.5px] text-danger">
              {invite.error instanceof ApiError ? invite.error.message : str("users_admin.create_user_error")}
            </span>
          )}
          {inviteSuccess && !invite.isError && (
            <div className="rounded-lg bg-primary-soft px-2.5 py-2 text-[11.5px] text-ink-soft">
              {str("users_admin.account_created_notice")}
            </div>
          )}
        </div>
      </form>

      {/* QR invite */}
      <div className="flex flex-col items-center rounded-xl border border-line bg-surface p-6 text-center">
        <div className="mb-3 flex w-full items-center justify-between">
          <div className="flex items-center gap-1.5">
            <QrCode className="h-3.5 w-3.5 text-primary" />
            <span className="font-head text-sm text-ink">{qrMode === "join" ? qrScanHeading : qrInstallHeading}</span>
          </div>
          <div className="flex rounded-md border border-line bg-paper p-0.5">
            <button
              type="button"
              onClick={() => setQrMode("join")}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${qrMode === "join" ? "bg-primary text-white" : "text-ink-faint hover:text-ink"}`}
            >
              {str("users_admin.qr_tab_join")}
            </button>
            <button
              type="button"
              onClick={() => setQrMode("install")}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${qrMode === "install" ? "bg-primary text-white" : "text-ink-faint hover:text-ink"}`}
            >
              {str("users_admin.qr_tab_install")}
            </button>
          </div>
        </div>
        {qrMode === "join" ? (
          <>
            {joinUrl && <QRCodeSVG value={joinUrl} size={140} />}
            <div className="mt-3 flex items-center gap-1.5">
              <Smartphone className="h-3 w-3 text-ink-faint" />
              <span className="text-[11.5px] text-ink-faint">{str("users_admin.join_qr_hint")}</span>
            </div>
            <div className="mt-3 flex w-full items-center gap-2 rounded-md bg-paper px-2.5 py-2">
              <span className="flex-1 truncate text-left text-[11px] text-ink-soft">{joinUrl}</span>
              <button
                onClick={() => joinUrl && navigator.clipboard.writeText(joinUrl)}
                className="flex-shrink-0 text-[11px] font-semibold text-primary"
              >
                {str("users_admin.copy")}
              </button>
            </div>
          </>
        ) : (
          <>
            <QRCodeSVG value={installUrl} size={140} />
            <div className="mt-3 flex items-center gap-1.5">
              <Smartphone className="h-3 w-3 text-ink-faint" />
              <span className="text-[11.5px] text-ink-faint">{str("users_admin.app_install_hint")}</span>
            </div>
            <div className="mt-3 flex w-full items-center gap-2 rounded-md bg-paper px-2.5 py-2">
              <span className="flex-1 truncate text-left text-[11px] text-ink-soft">{installUrl}</span>
              <button
                onClick={() => navigator.clipboard.writeText(installUrl)}
                className="flex-shrink-0 text-[11px] font-semibold text-primary"
              >
                {str("users_admin.copy")}
              </button>
            </div>
          </>
        )}
        <span className="mt-2 text-[10.5px] text-ink-faint">{str("users_admin.kiosk_hint")}</span>
      </div>
    </div>
  );
}
