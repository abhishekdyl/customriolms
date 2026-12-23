"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import {
  Upload, Send, QrCode, Smartphone, ShieldCheck, ShieldQuestion, UserMinus, Check, X, UserCog, Users as UsersIcon,
  Plus, Trash2, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QRCodeSVG } from "@/components/shell/qr-code";
import { UserProfileDialog } from "@/components/shell/users/user-profile-dialog";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { useMyOrg, useUpdateMyOrg } from "@/lib/hooks/use-orgs";
import { useTeams } from "@/lib/hooks/use-teams";
import { useProfileFields, useCreateProfileField, useDeleteProfileField } from "@/lib/hooks/use-profile-fields";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import {
  useUsers, useInviteUser, useBulkInvite, useChangeRole, useChangeTeam, useUpdateUserStatus, useRemoveUser,
  useSetManagedTeams,
} from "@/lib/hooks/use-users";
import { useCustomRoles } from "@/lib/hooks/use-custom-roles";
import { hasCapability } from "@/lib/capabilities";
import { ApiError, PLAN_LIMIT_ERROR_CODE } from "@/lib/api-client";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
import { toastSuccess } from "@/lib/toast";
import type { AppUser, BulkInviteResult, CustomRole, ProfileField, ProfileFieldType, RoleName } from "@/lib/types";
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

function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

const roleOptions: RoleName[] = ["learner", "team_lead", "org_admin"];
// "custom" is deliberately excluded here and handled with its own
// per-custom-role options below — roleLabel still needs the key so
// Record<RoleName, string> stays total. Values are registry keys
// (role.*), resolved at render time via a str() lookup — kept as the
// canonical English label only for readability here.
const roleLabelKey: Record<RoleName, string> = { super_admin: "role.super_admin", org_admin: "role.org_admin", team_lead: "role.team_lead", learner: "role.learner", custom: "role.custom" };

// A <select>'s value can only be one string, so a custom role is
// encoded as "custom:<roleId>" — decoded back into {role, custom_role_id}
// right before it reaches the API. Built-in roles pass through as-is.
function encodeRoleValue(role: RoleName, customRoleId?: string | null): string {
  return role === "custom" && customRoleId ? `custom:${customRoleId}` : role;
}
function decodeRoleValue(value: string): { role: RoleName; custom_role_id: string | null } {
  if (value.startsWith("custom:")) return { role: "custom", custom_role_id: value.slice("custom:".length) };
  return { role: value as RoleName, custom_role_id: null };
}
/** Renders the 3 built-in options an Org Admin can hand out, plus one
 * option per custom role the org has defined. */
function RoleOptions({ customRoles }: { customRoles: CustomRole[] | undefined }) {
  const str = useStr();
  return (
    <>
      {roleOptions.map((r) => (
        <option key={r} value={r}>{str(roleLabelKey[r])}</option>
      ))}
      {customRoles?.map((cr) => (
        <option key={cr.id} value={`custom:${cr.id}`}>{cr.name}</option>
      ))}
    </>
  );
}

/** Which teams a given Team Lead can see and manage — by default every
 * team in the org (managed_team_ids is null); an Org Admin can narrow
 * that here to an explicit subset, or reset it back to "all". */
function ManagedTeamsDialog({ user, onClose }: { user: AppUser; onClose: () => void }) {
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

/** One form control for an org-defined custom profile field, matching the
 * same set of types the field catalog supports (see
 * backend/app/models/profile_field.py). Shared by the single "Create a
 * user" form below — the invite flow that previously never asked for
 * these at all. */
// A sensible example value per field type, so a downloaded template row
// is something an admin can just overwrite rather than puzzle out. A
// required field gets a value that visibly flags itself as a stand-in
// ("Required - replace", "REQUIRED_TRUE") rather than something that
// looks like real data (an admin who re-uploads the template unedited
// as a test should still get real example users, but notice instantly
// which cells were the ones they had to fill in for real).
function exampleValueFor(field: ProfileField): string {
  const tag = field.required ? "REQUIRED" : "optional";
  switch (field.field_type) {
    case "checkbox":
      return field.required ? "true" : "false";
    case "radio":
    case "select":
      return field.options[0] ?? tag;
    case "textarea":
      return field.required ? "Required - replace with real notes" : "Optional notes";
    case "datetime":
      return "2026-01-15T09:00";
    default:
      return field.required ? "Required - replace with real value" : "Optional";
  }
}

// Only name/email are mandatory (see invite_service.bulk_invite_from_csv's
// row check); team_name/role/phone/location/city/country are all
// optional — a blank team_name creates the user with no team at all
// (so a row can bulk-invite an individual user without one), and
// everything else left blank is simply not set on that user (same as
// leaving a field blank on the single-invite form). One column per custom field
// the org has actually defined (keyed by shortname — exactly what the
// backend's CSV reader matches on) is appended after those eight fixed
// columns, so the template an admin downloads always matches what
// bulk-invite expects right now, mandatory fields included. Takes the
// live field list directly rather than trusting a value already in
// React state, so a template built the instant after a field was
// added/removed is never stale. The asterisk convention used in the UI
// hint below is deliberately NOT baked into these header names — the
// backend matches columns by exact name ("name", not "name*"), so a
// literal asterisk in the header would break a re-upload of this exact
// file.
function buildCsvTemplate(customFields: ProfileField[]): string {
  const headers = ["name", "email", "team_name", "role", "phone", "location", "city", "country", ...customFields.map((f) => f.shortname)];
  const exampleRow = ["Jane Doe", "jane.doe@example.com", "Assembly Line Ops", "learner", "+919876543210", "HQ", "Bengaluru", "India", ...customFields.map(exampleValueFor)];
  return `${headers.join(",")}\n${exampleRow.join(",")}\n`;
}

function downloadCsvTemplate(customFields: ProfileField[]) {
  const blob = new Blob([buildCsvTemplate(customFields)], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bulk-invite-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// Values are registry keys (users_admin.field_type_*), resolved at
// render time via str() — see fieldTypeOptions usages below.
const fieldTypeOptionKeys: { value: ProfileFieldType; key: string }[] = [
  { value: "input", key: "users_admin.field_type_short_text" },
  { value: "textarea", key: "users_admin.field_type_long_text" },
  { value: "checkbox", key: "users_admin.field_type_checkbox" },
  { value: "radio", key: "users_admin.field_type_radio" },
  { value: "select", key: "users_admin.field_type_select" },
  { value: "datetime", key: "users_admin.field_type_datetime" },
];

/** Moved here from Org Settings — these are about who gets asked what
 * when they're added, same audience as the rest of this page. */
function CustomFieldsCard({ canManage }: { canManage: boolean }) {
  const { data: fields = [], isLoading } = useProfileFields();
  const create = useCreateProfileField();
  const del = useDeleteProfileField();
  const [adding, setAdding] = useState(false);
  const [shortname, setShortname] = useState("");
  const [name, setName] = useState("");
  const [fieldType, setFieldType] = useState<ProfileFieldType>("input");
  const [options, setOptions] = useState("");
  const [required, setRequired] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const str = useStr();

  const needsOptions = fieldType === "radio" || fieldType === "select";

  const reset = () => {
    setAdding(false); setShortname(""); setName(""); setFieldType("input");
    setOptions(""); setRequired(false); setLocalError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShortname = shortname.trim().toLowerCase().replace(/\s+/g, "_");
    if (!cleanShortname || !name.trim()) {
      setLocalError(str("users_admin.shortname_label_required_error"));
      return;
    }
    const optionList = options.split(",").map((o) => o.trim()).filter(Boolean);
    if (needsOptions && optionList.length === 0) {
      setLocalError(str("users_admin.options_required_error"));
      return;
    }
    setLocalError(null);
    create.mutate(
      { shortname: cleanShortname, name: name.trim(), field_type: fieldType, options: optionList, required },
      {
        onSuccess: () => { reset(); toastSuccess(str("users_admin.field_added_toast")); },
        onError: (err) => setLocalError(err instanceof ApiError ? err.message : str("users_admin.field_create_error")),
      }
    );
  };

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink">{str("users_admin.custom_fields_title")}</span>
        {canManage && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-[12.5px] font-medium text-primary">
            <Plus size={14} /> {str("users_admin.add_field")}
          </button>
        )}
      </div>
      <p className="mb-3 text-[11px] text-ink-faint">
        {str("users_admin.custom_fields_desc")}
      </p>

      {isLoading ? (
        <p className="text-[12.5px] text-ink-faint">{str("users_admin.loading")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {fields.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5">
              <div>
                <div className="text-[13px] text-ink">
                  {f.name} {f.required && <span className="text-danger">*</span>}
                </div>
                <div className="text-[11px] text-ink-faint">
                  {str(fieldTypeOptionKeys.find((o) => o.value === f.field_type)?.key ?? "")} · {f.shortname}
                  {f.options.length > 0 && ` · ${f.options.join(", ")}`}
                </div>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => del.mutate(f.id)}
                  disabled={del.isPending}
                  className="flex-shrink-0 rounded-md p-1.5 text-ink-faint hover:bg-danger-soft hover:text-danger"
                  aria-label={`Delete ${f.name}`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          {fields.length === 0 && !adding && <p className="text-[12.5px] text-ink-faint">{str("users_admin.no_custom_fields")}</p>}
        </div>
      )}

      {adding && (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3 rounded-md border border-line-soft bg-bg-soft p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-ink">{str("users_admin.new_field")}</span>
            <button type="button" onClick={reset} className="text-ink-faint"><X size={14} /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.label")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={str("users_admin.label_placeholder")} maxLength={200} />
            </div>
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.shortname_label")}</Label>
              <Input value={shortname} onChange={(e) => setShortname(e.target.value)} placeholder={str("users_admin.shortname_placeholder")} maxLength={100} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.field_type_label")}</Label>
              <select
                value={fieldType}
                onChange={(e) => setFieldType(e.target.value as ProfileFieldType)}
                className="h-10 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] outline-none focus-visible:border-primary"
              >
                {fieldTypeOptionKeys.map((o) => <option key={o.value} value={o.value}>{str(o.key)}</option>)}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
                {str("users_admin.required")}
              </label>
            </div>
          </div>
          {needsOptions && (
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.options_label")}</Label>
              <Input value={options} onChange={(e) => setOptions(e.target.value)} placeholder={str("users_admin.options_placeholder")} />
            </div>
          )}
          {localError && <p className="text-[12px] text-danger">{localError}</p>}
          <div className="flex items-center gap-2">
            {/* "Add field" IS this form's save button — there's no separate
             * draft state to commit, each field is created the moment
             * it's submitted. */}
            <Button type="submit" disabled={create.isPending}>{create.isPending ? str("users_admin.adding") : str("users_admin.add_field")}</Button>
            <button type="button" onClick={reset} className="text-[12.5px] text-ink-faint">{str("users_admin.cancel")}</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function UsersPage() {
  const { data: org } = useMyOrg();
  const { data: teams } = useTeams();
  const { data: users, isLoading } = useUsers();
  const pageTitle = useUIString("nav.users");
  const createUserHeading = useUIString("users.create_user_heading");
  const qrScanHeading = useUIString("users.qr_scan_heading");
  const qrInstallHeading = useUIString("users_admin.qr_install_heading");
  const allUsersLabel = useUIString("users.all_users_label");
  const activeLabel = useUIString("users.active_label");
  const str = useStr();
  const { data: customRoles } = useCustomRoles();
  const { data: profileFields, isLoading: fieldsLoading, refetch: refetchProfileFields } = useProfileFields();
  const requiredFields = profileFields?.filter((f) => f.required) ?? [];
  const { data: me } = useCurrentUser();
  // Each backed by its own require_capability gate on the server
  // (users.manage_profile / users.login_as) — anyone with that capability,
  // not just Org Admin/Super Admin, should see the matching control. A
  // custom role that was granted one but not the other (or neither) only
  // gets exactly what it was granted; a Team Lead who can open this page
  // but lacks both still gets a read-only view of the same dialog.
  const canEditProfile = hasCapability(me, "users.manage_profile");
  const canLoginAs = hasCapability(me, "users.login_as");
  // Same capability PATCH /orgs/me itself is gated on server-side — an
  // Org Admin (or a custom role granted it) can edit the allowed-domains
  // allowlist; everyone else who can see this page just sees it read-only
  // via the domainRestricted banner further down.
  const canManageDomains = hasCapability(me, "org_settings.manage");
  // Gates the Custom Profile Fields card's Add/Delete controls — mirrors
  // the server's own org-profile-fields router, which requires this
  // capability for every verb including the list GET.
  const canManageProfileFields = hasCapability(me, "profile_fields.manage");
  const updateOrg = useUpdateMyOrg();
  // null = "no local edit yet, just show the server value" — reset back
  // to null on a successful save so it then tracks the fresh org.allowed_domains
  // again rather than drifting from it.
  const [domainsDraft, setDomainsDraft] = useState<string | null>(null);
  const domainsValue = domainsDraft ?? (org?.allowed_domains.join(", ") ?? "");
  const domainsDirty = domainsDraft !== null && domainsDraft !== (org?.allowed_domains.join(", ") ?? "");
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [managedTeamsUserId, setManagedTeamsUserId] = useState<string | null>(null);

  const invite = useInviteUser();
  const bulkInvite = useBulkInvite();
  const changeRole = useChangeRole();
  const changeTeam = useChangeTeam();
  const updateStatus = useUpdateUserStatus();
  const remove = useRemoveUser();

  // Same draft-until-Save pattern as everywhere else: picking a new role
  // in a row's dropdown only edits this local map — it doesn't reach the
  // server until that row's own Save is clicked, and Cancel discards it.
  // Stored as the <select>'s encoded value ("learner", "custom:<id>", …)
  // rather than RoleName, since a custom role needs its id carried
  // alongside — see encodeRoleValue/decodeRoleValue.
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteTeamId, setInviteTeamId] = useState("");
  const [inviteRoleValue, setInviteRoleValue] = useState<string>("learner");
  // Org-defined custom field values for the single "Create a user" form,
  // keyed by shortname — same shape bulk CSV invite already sent, just
  // never collected here until now. A required field blocks submit (see
  // missingRequiredField below), same enforcement the backend repeats.
  const [inviteCustomValues, setInviteCustomValues] = useState<Record<string, string>>({});
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bulkResult, setBulkResult] = useState<BulkInviteResult | null>(null);
  const [seatLimitMessage, setSeatLimitMessage] = useState<string | null>(null);

  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTeamId, setBulkTeamId] = useState("");
  const [bulkRole, setBulkRole] = useState<string>("");
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const domainRestricted = (org?.allowed_domains?.length ?? 0) > 0;
  const activeCount = users?.filter((u) => u.status !== "suspended" && u.status !== "deactivated").length ?? 0;
  const seatLimit = org?.user_limit ?? 0;
  const atLimit = seatLimit > 0 && activeCount >= seatLimit;
  const suspendedCount = users?.filter((u) => u.status === "suspended").length ?? 0;
  // Dynamic origin (not a hardcoded domain) so this works correctly on
  // whatever this deployment is actually reachable at — a custom
  // domain in production, or a LAN IP while testing locally.
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  // Prefills the "Register as a user" tab with this org's code already
  // typed in (see app/(auth)/register/page.tsx's query-param handling) —
  // was previously a dead link (https://app.riosmartlms.com/join/{slug}
  // with no matching page anywhere in the app).
  const joinUrl = org ? `${origin}/register?mode=user&org=${org.slug}` : "";
  // Not org-scoped — installing the PWA is the same one app for
  // everyone, see app/install/page.tsx.
  const installUrl = `${origin}/install`;
  const [qrMode, setQrMode] = useState<"join" | "install">("join");

  // Mirrors the backend's own check (invite_single_user 400s on exactly
  // this) — caught here first so the admin sees which field is missing
  // without a round-trip, same as the name/email checks already do.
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

  // Shared by the file-picker and the drag-and-drop path below — a
  // non-empty seat_limited list means rows further down the CSV never
  // even got attempted once the org ran out of seats mid-import (see
  // BulkInviteResult's own docstring), so that's worth the same
  // "Upgrade Plan" popup an outright-blocked single invite gets, even
  // though this is a 200 response, not an ApiError.
  const runBulkInvite = (file: File) => {
    setBulkResult(null);
    bulkInvite.mutate(file, {
      onSuccess: (result) => {
        setBulkResult(result);
        if (result.seat_limited.length > 0) {
          setSeatLimitMessage(
            `${result.seat_limited.length} row${result.seat_limited.length === 1 ? "" : "s"} couldn't be invited — your org is at its ${seatLimit}-seat limit.`,
          );
        }
      },
    });
  };

  const onCsvSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    runBulkInvite(file);
    e.target.value = "";
  };

  const [isDraggingCsv, setIsDraggingCsv] = useState(false);

  const handleCsvDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingCsv(false);
    if (atLimit) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      alert(str("users_admin.csv_drop_error"));
      return;
    }
    runBulkInvite(file);
  };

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
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>

      {/* Seat usage banner */}
      <div className={`mb-5 flex items-center gap-3 rounded-lg border px-4 py-3 ${atLimit ? "border-danger bg-danger-soft" : "border-line bg-surface"}`}>
        <ShieldCheck className={`h-4 w-4 flex-shrink-0 ${atLimit ? "text-danger" : "text-ink-soft"}`} />
        <div className="flex-1">
          <div className="text-[13px] font-medium text-ink">{str("users_admin.seats_used", { active: activeCount, limit: seatLimit })}</div>
          <div className="text-[11px] text-ink-faint">
            {str("users_admin.seats_hint_base")}
            {suspendedCount > 0 ? str("users_admin.seats_hint_suspended_suffix", { count: suspendedCount }) : ""}.
          </div>
        </div>
        <div className="h-1.5 w-24 flex-shrink-0 rounded-full bg-line-soft">
          <div
            className={`h-1.5 rounded-full ${atLimit ? "bg-danger" : activeCount / (seatLimit || 1) > 0.8 ? "bg-amber" : "bg-primary"}`}
            style={{ width: `${Math.min(100, (activeCount / (seatLimit || 1)) * 100)}%` }}
          />
        </div>
        {atLimit && me?.role === "org_admin" && (
          <Link href={`/${org?.slug}/billing#upgrade`}>
            <Button size="sm">Upgrade Plan</Button>
          </Link>
        )}
      </div>
      {seatLimitMessage && <PlanLimitDialog message={seatLimitMessage} onClose={() => setSeatLimitMessage(null)} />}

      {/* Org-level invite controls — who can join, and what they're asked
       * on the way in. Side by side since they're both small, related
       * settings rather than the main business of this page. */}
      <div className="mb-5 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Allowed email domains */}
        <div className="rounded-lg border border-line bg-surface px-4 py-3.5">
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

        <CustomFieldsCard canManage={canManageProfileFields} />
      </div>

      {/* Invite tools */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Bulk CSV */}
        <div
          onDragOver={(e) => { e.preventDefault(); if (!atLimit && !bulkInvite.isPending) setIsDraggingCsv(true); }}
          onDragLeave={() => setIsDraggingCsv(false)}
          onDrop={bulkInvite.isPending ? undefined : handleCsvDrop}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
            isDraggingCsv ? "border-primary bg-primary-soft" : "border-line bg-surface"
          }`}
        >
          {bulkInvite.isPending ? (
            // Replaces the whole drop-zone (not just the button text) while
            // the request is in flight — a bulk file can take a real few
            // seconds to process, and the button-label-only version before
            // this read as the page having silently done nothing.
            <>
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <div className="mt-2.5 text-[13px] font-medium text-ink">{str("users_admin.bulk_csv_uploading_title")}</div>
              <div className="mt-1 text-xs text-ink-faint">{str("users_admin.bulk_csv_uploading_hint")}</div>
            </>
          ) : (
            <>
              <Upload className="h-5 w-5 text-ink-faint" />
              <div className="mt-2.5 text-[13px] text-ink">{str("users_admin.bulk_csv_drop")}</div>
              <div className="mt-1 text-xs text-ink-faint">
                {str("users_admin.bulk_csv_auto_assign")}
                {domainRestricted ? str("users_admin.bulk_csv_rows_skipped_suffix", { domains: org!.allowed_domains.map((d) => "@" + d).join("/") }) : ""}
              </div>
              <div className="mt-1 text-[11px] text-ink-faint">
                {str("users_admin.bulk_csv_required_cols")}
              </div>
              {requiredFields.length > 0 && (
                <div className="mt-1 text-[11px] text-ink-faint">
                  {str("users_admin.bulk_csv_must_include", { fields: requiredFields.map((f) => f.shortname).join(", ") })}
                </div>
              )}
              {atLimit ? (
                <div className="mt-2.5 text-[11.5px] text-danger">{str("users_admin.bulk_csv_blocked")}</div>
              ) : (
                <>
                  <button onClick={() => fileInputRef.current?.click()} className="mt-2.5 text-xs font-medium text-primary">
                    {str("users_admin.choose_csv")}
                  </button>
                  <button
                    onClick={async () => {
                      // Org fields can be added/removed at any time, so pull
                      // the latest list right before building the file
                      // instead of trusting whatever happened to be cached —
                      // a stale template missing a newly-required column is
                      // exactly the "mandatory field nahi bana" bug this is
                      // meant to prevent.
                      const fresh = await refetchProfileFields();
                      downloadCsvTemplate(fresh.data ?? profileFields ?? []);
                    }}
                    disabled={fieldsLoading}
                    className="mt-1 text-[11px] text-ink-faint underline disabled:opacity-50"
                  >
                    {str("users_admin.download_template")}
                  </button>
                  <input ref={fileInputRef} type="file" accept=".csv" onChange={onCsvSelected} className="hidden" />
                </>
              )}
            </>
          )}
          {bulkResult && (
            <div className="mt-3 w-full rounded-lg bg-paper p-2.5 text-left text-[11px] text-ink-soft">
              <div className="font-medium text-success">{str("users_admin.invited_count", { count: bulkResult.invited })}</div>
              {bulkResult.invited > 0 && (
                <div className="mt-0.5">
                  {str("users_admin.temp_password_notice")}
                </div>
              )}
              {bulkResult.skipped.length > 0 && <div>{str("users_admin.already_registered", { count: bulkResult.skipped.length })}</div>}
              {bulkResult.domain_rejected.length > 0 && <div>{str("users_admin.outside_allowed_domain", { count: bulkResult.domain_rejected.length })}</div>}
              {bulkResult.seat_limited.length > 0 && <div>{str("users_admin.skipped_no_seats", { count: bulkResult.seat_limited.length })}</div>}
            </div>
          )}
          {bulkInvite.isError && (
            <div className="mt-2 text-[11px] text-danger">
              {bulkInvite.error instanceof ApiError ? bulkInvite.error.message : str("users_admin.csv_upload_failed")}
            </div>
          )}
        </div>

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
            {/* Two different QR codes live in one tile rather than a
             * second grid tile — same compact-UI preference as the
             * Enroll dropdown elsewhere in this app. */}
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

      {/* Users table */}
      <div className="rounded-xl border border-line bg-surface">
        <div className="border-b border-line-soft px-5 py-3.5">
          <span className="font-head text-[14.5px] text-ink">{allUsersLabel} ({users?.length ?? 0}) · {activeCount} {activeLabel}</span>
        </div>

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
                {[str("users_admin.col_name"), str("users_admin.col_team"), str("users_admin.col_role"), str("users_admin.col_progress"), str("users_admin.col_actions")].map((h) => (
                  <th key={h} className="border-b border-line-soft px-5 py-2.5 text-left text-[11.5px] font-medium text-ink-faint">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users?.map((u: AppUser) => {
                const suspended = u.status === "suspended";
                // A user who self-registered via the public user-registration
                // form (org picked by slug) lands here, not status=active —
                // see auth.py's register_user. Nothing else creates this
                // status today, so "invited" here always means "pending
                // approval", not "admin sent an invite link".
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
                    <td className="border-b border-line-soft px-5 py-3 text-xs text-ink-faint" title={str("users_admin.progress_not_built_tooltip")}>—</td>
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
