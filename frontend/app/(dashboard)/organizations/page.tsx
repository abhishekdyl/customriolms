"use client";
import { useMemo, useState } from "react";
import { Plus, Building2, Users as UsersIcon, Search, Bell, Pencil, Lock, Unlock, Eye, CalendarClock, Database, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OrgDetailDrawer } from "@/components/shell/org-detail-drawer";
import {
  useOrgs, useCreateOrg, useUpdateOrg, useUpdateOrgAdmin, useUpdateOrgStatus,
  useApproveOrgDeletion, useRejectOrgDeletion, useUrgentDeleteOrg, useProvisionOrgSchema,
} from "@/lib/hooks/use-orgs";
import { ApiError } from "@/lib/api-client";
import { toastError, toastErrorMessage, toastSuccess } from "@/lib/toast";
import { planLabel, statusStyle, formatDate, daysLeft } from "@/lib/org-display";
import type { Org, OrgPlan, OrgStatus } from "@/lib/types";

const statusFilters: { id: "all" | OrgStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "trial", label: "Trial" },
  { id: "suspended", label: "Suspended" },
];

function CreateOrgDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const createOrg = useCreateOrg();
  const [form, setForm] = useState({ org_name: "", plan: "starter" as OrgPlan, admin_name: "", admin_email: "", admin_password: "" });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    createOrg.mutate(form, {
      onSuccess: () => {
        onOpenChange(false);
        setForm({ org_name: "", plan: "starter", admin_name: "", admin_email: "", admin_password: "" });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New organization</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3.5 p-6">
          {createOrg.isError && (
            <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              {createOrg.error instanceof ApiError ? createOrg.error.message : "Something went wrong."}
            </p>
          )}
          <div>
            <Label className="mb-1.5 block">Organization name</Label>
            <Input value={form.org_name} onChange={(e) => setForm({ ...form, org_name: e.target.value })} placeholder="Acme Manufacturing" required />
          </div>
          <div>
            <Label className="mb-1.5 block">Plan</Label>
            <select
              value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value as OrgPlan })}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
            >
              <option value="free">Free (up to 10 users)</option>
              <option value="starter">Starter (up to 20 users)</option>
              <option value="growth">Growth (up to 100 users)</option>
              <option value="enterprise">Enterprise (up to 500 users)</option>
            </select>
          </div>
          <div className="mt-2 border-t border-line-soft pt-3.5">
            <p className="mb-2.5 text-xs font-medium text-ink-faint">First Org Admin for this org</p>
          </div>
          <div>
            <Label className="mb-1.5 block">Admin name</Label>
            <Input value={form.admin_name} onChange={(e) => setForm({ ...form, admin_name: e.target.value })} required />
          </div>
          <div>
            <Label className="mb-1.5 block">Admin email</Label>
            <Input type="email" value={form.admin_email} onChange={(e) => setForm({ ...form, admin_email: e.target.value })} required />
          </div>
          <div>
            <Label className="mb-1.5 block">Temporary password</Label>
            <Input type="password" minLength={8} value={form.admin_password} onChange={(e) => setForm({ ...form, admin_password: e.target.value })} required />
          </div>
          <Button type="submit" className="mt-2" disabled={createOrg.isPending}>
            {createOrg.isPending ? "Creating…" : "Create organization"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The deletion-request review strip at the top of EditOrgDialog —
 * rendered once EITHER an Org Admin has asked for deletion
 * (deletion_requested_at) OR a Super Admin has suspended this org
 * directly from the status dropdown, which starts the same countdown
 * with no request involved (deletion_approved_at set, deletion_requested_at
 * still null — see update_org_status's docstring). Separate component
 * so its own confirm-text state resets cleanly per org without
 * entangling the rest of the dialog's form state. */
function DeletionRequestPanel({ org, onDeleted }: { org: Org; onDeleted: () => void }) {
  const approve = useApproveOrgDeletion();
  const reject = useRejectOrgDeletion();
  const urgentDelete = useUrgentDeleteOrg();
  const [confirmUrgent, setConfirmUrgent] = useState(false);
  const [urgentConfirmText, setUrgentConfirmText] = useState("");

  const eligible = !!org.deletion_eligible_at && new Date(org.deletion_eligible_at) <= new Date();
  const daysSuspended = org.deletion_approved_at
    ? Math.floor((Date.now() - new Date(org.deletion_approved_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return (
    <div className="rounded-lg border border-danger/30 bg-danger-soft p-3.5">
      <p className="mb-1 text-xs font-semibold text-danger">
        {org.deletion_requested_at ? "Deactivate / Delete requested" : "Suspended — pending deletion"}
      </p>
      <p className="mb-2 text-[12.5px] text-ink-soft">
        {org.deletion_requested_at ? (
          <>
            Requested {formatDate(org.deletion_requested_at)}
            {org.deletion_request_note && <>: &ldquo;{org.deletion_request_note}&rdquo;</>}
          </>
        ) : (
          "Suspended directly by a Super Admin — no Org Admin request involved."
        )}
      </p>

      {org.deletion_requested_at && !org.deletion_approved_at ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => approve.mutate(org.id)}
            disabled={approve.isPending}
            className="rounded-md border border-danger px-3 py-1.5 text-xs font-medium text-danger"
          >
            {approve.isPending ? "Approving…" : "Approve (suspend now)"}
          </button>
          <button
            type="button"
            onClick={() => reject.mutate(org.id)}
            disabled={reject.isPending}
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-soft"
          >
            {reject.isPending ? "Rejecting…" : "Reject"}
          </button>
        </div>
      ) : eligible ? (
        <div>
          <p className="mb-2 text-[12.5px] font-medium text-danger">
            This organisation has been suspended for {daysSuspended} day{daysSuspended === 1 ? "" : "s"}. Delete it
            permanently?
          </p>
          {!confirmUrgent ? (
            <button
              type="button"
              onClick={() => setConfirmUrgent(true)}
              className="rounded-md border border-danger bg-danger px-3 py-1.5 text-xs font-medium text-white"
            >
              Delete everything permanently
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Input
                value={urgentConfirmText}
                onChange={(e) => setUrgentConfirmText(e.target.value)}
                placeholder={org.name}
                className="h-8 max-w-[180px] text-xs"
              />
              <button
                type="button"
                onClick={() => urgentDelete.mutate(org.id, { onSuccess: onDeleted })}
                disabled={urgentConfirmText !== org.name || urgentDelete.isPending}
                className="rounded-md border border-danger bg-danger px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                {urgentDelete.isPending ? "Deleting…" : "Confirm permanent delete"}
              </button>
              <button type="button" onClick={() => setConfirmUrgent(false)} className="text-xs text-ink-faint">
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : (
        <div>
          <p className="mb-2 text-[12.5px] text-ink-soft">
            Approved — organisation suspended. It'll be eligible for permanent deletion from{" "}
            {formatDate(org.deletion_eligible_at!)} onward.
          </p>
          {!confirmUrgent ? (
            <button
              type="button"
              onClick={() => setConfirmUrgent(true)}
              className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-soft"
            >
              Force delete now (skip waiting)
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Input
                value={urgentConfirmText}
                onChange={(e) => setUrgentConfirmText(e.target.value)}
                placeholder={org.name}
                className="h-8 max-w-[180px] text-xs"
              />
              <button
                type="button"
                onClick={() => urgentDelete.mutate(org.id, { onSuccess: onDeleted })}
                disabled={urgentConfirmText !== org.name || urgentDelete.isPending}
                className="rounded-md border border-danger bg-danger px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                {urgentDelete.isPending ? "Deleting…" : "Confirm permanent delete"}
              </button>
              <button type="button" onClick={() => setConfirmUrgent(false)} className="text-xs text-ink-faint">
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {(approve.isError || reject.isError || urgentDelete.isError) && (
        <p className="mt-2 text-[11.5px] text-danger">
          {[approve.error, reject.error, urgentDelete.error]
            .filter((e): e is ApiError => e instanceof ApiError)
            .map((e) => e.message)[0] ?? "Something went wrong — try again."}
        </p>
      )}
    </div>
  );
}

function EditOrgDialog({ org, onOpenChange }: { org: Org | null; onOpenChange: (v: boolean) => void }) {
  const updateOrg = useUpdateOrg();
  const updateAdmin = useUpdateOrgAdmin();
  const [form, setForm] = useState({
    name: org?.name ?? "", plan: (org?.plan ?? "starter") as OrgPlan, user_limit: org?.user_limit ?? 20,
    course_limit: (org?.course_limit ?? null) as number | null,
  });
  // Comma/space-separated domains, typed as free text and split on
  // submit — matches how it's DISPLAYED read-only elsewhere (Org Admin's
  // own Settings page, users/page.tsx's bulk-import hint), just editable
  // here since this is the only place in the app that can set it.
  const [allowedDomains, setAllowedDomains] = useState(org?.allowed_domains?.join(", ") ?? "");
  // The Org Admin's own details are shown read-only by default — this is
  // someone else's account, being edited from the platform side, not a
  // field on the org itself — and only unlocked on request so it's never
  // changed by accident while editing the org's plan/seats.
  const [adminEditable, setAdminEditable] = useState(false);
  const [adminName, setAdminName] = useState(org?.admin_name ?? "");
  const [adminEmail, setAdminEmail] = useState(org?.admin_email ?? "");
  const [adminPassword, setAdminPassword] = useState("");

  // Reset the form whenever a different org is opened for editing.
  useMemo(() => {
    if (org) {
      setForm({ name: org.name, plan: org.plan, user_limit: org.user_limit, course_limit: org.course_limit });
      setAllowedDomains(org.allowed_domains?.join(", ") ?? "");
      setAdminEditable(false);
      setAdminName(org.admin_name ?? "");
      setAdminEmail(org.admin_email ?? "");
      setAdminPassword("");
    }
  }, [org]);

  if (!org) return null;

  const adminChanged =
    adminEditable && (adminName.trim() !== (org.admin_name ?? "") || adminEmail.trim() !== (org.admin_email ?? "") || adminPassword.trim() !== "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // Strip a leading "@" some admins will type out of habit — the
    // backend (and every place that checks this list, e.g.
    // invite_service.create_user) compares against the bare domain with
    // no "@", so a stored "@example.com" would silently never match.
    const domains = allowedDomains
      .split(",")
      .map((d) => d.trim().replace(/^@+/, ""))
      .filter(Boolean);
    updateOrg.mutate(
      { id: org.id, name: form.name, plan: form.plan, user_limit: form.user_limit, course_limit: form.course_limit, allowed_domains: domains },
      {
        onSuccess: () => {
          if (adminChanged && org.admin_id) {
            updateAdmin.mutate(
              {
                id: org.id,
                name: adminName.trim() !== (org.admin_name ?? "") ? adminName.trim() : undefined,
                email: adminEmail.trim() !== (org.admin_email ?? "") ? adminEmail.trim() : undefined,
                password: adminPassword.trim() || undefined,
              },
              { onSuccess: () => onOpenChange(false) }
            );
          } else {
            onOpenChange(false);
          }
        },
      }
    );
  };

  return (
    <Dialog open={!!org} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit organization</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3.5 p-6">
          {(org.deletion_requested_at || org.deletion_approved_at) && (
            <DeletionRequestPanel org={org} onDeleted={() => onOpenChange(false)} />
          )}
          {(updateOrg.isError || updateAdmin.isError) && (
            <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              {updateOrg.error instanceof ApiError ? updateOrg.error.message
                : updateAdmin.error instanceof ApiError ? updateAdmin.error.message
                : "Something went wrong."}
            </p>
          )}
          <div>
            <Label className="mb-1.5 block">Organization name</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <Label className="mb-1.5 block">Plan</Label>
            <select
              value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value as OrgPlan })}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
            >
              <option value="free">Free</option>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </div>
          <div>
            <Label className="mb-1.5 block">Seat limit</Label>
            <Input
              type="number"
              min={1}
              value={form.user_limit}
              onChange={(e) => setForm({ ...form, user_limit: Number(e.target.value) })}
              required
            />
            <p className="mt-1 text-[11px] text-ink-faint">Changing plan resets this to that plan&apos;s default unless you edit it here too.</p>
          </div>
          <div>
            <Label className="mb-1.5 block">Course limit</Label>
            <Input
              type="number"
              min={1}
              placeholder="Unlimited"
              value={form.course_limit ?? ""}
              onChange={(e) => setForm({ ...form, course_limit: e.target.value === "" ? null : Number(e.target.value) })}
            />
            <p className="mt-1 text-[11px] text-ink-faint">
              Leave blank for unlimited (Enterprise&apos;s default). Changing plan resets this to that plan&apos;s default unless you edit it here too.
            </p>
          </div>
          <div>
            <Label className="mb-1.5 block">Allowed email domains</Label>
            <Input
              placeholder="example.com, partner-example.com"
              value={allowedDomains}
              onChange={(e) => setAllowedDomains(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-ink-faint">
              Comma-separated, no &quot;@&quot; needed. Blocks invites, bulk CSV rows, and self-registration from any other
              email domain. Leave blank to allow any domain.
            </p>
          </div>

          <div className="mt-1 border-t border-line-soft pt-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-medium text-ink-faint">Org Admin for this org</p>
              {org.admin_id && (
                <button
                  type="button"
                  onClick={() => setAdminEditable((v) => !v)}
                  className="flex items-center gap-1 text-[11.5px] font-medium text-primary"
                >
                  {adminEditable ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {adminEditable ? "Lock" : "Edit"}
                </button>
              )}
            </div>
            {!org.admin_id ? (
              <p className="text-[12.5px] text-ink-faint">This org has no Org Admin yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                <div>
                  <Label className="mb-1.5 block">Admin name</Label>
                  <Input value={adminName} disabled={!adminEditable} onChange={(e) => setAdminName(e.target.value)} />
                </div>
                <div>
                  <Label className="mb-1.5 block">Admin email</Label>
                  <Input type="email" value={adminEmail} disabled={!adminEditable} onChange={(e) => setAdminEmail(e.target.value)} />
                </div>
                {adminEditable && (
                  <div>
                    <Label className="mb-1.5 block">Reset password (optional)</Label>
                    <Input
                      type="password" minLength={8} placeholder="Leave blank to keep their current password"
                      value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)}
                    />
                    <p className="mt-1 text-[11px] text-ink-faint">
                      Setting this signs them out everywhere and forces them to pick a new password on next login.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <Button type="submit" className="mt-2" disabled={updateOrg.isPending || updateAdmin.isPending}>
            {updateOrg.isPending || updateAdmin.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex-1 rounded-xl border border-line bg-surface p-4">
      <div className="text-xs text-ink-faint">{label}</div>
      <div className="mt-1 font-head text-2xl text-ink">{value}</div>
    </div>
  );
}

export default function OrganizationsPage() {
  const { data: orgs, isLoading, isError } = useOrgs();
  const updateStatus = useUpdateOrgStatus();
  const provisionSchema = useProvisionOrgSchema();
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Org | null>(null);
  const [viewingOrg, setViewingOrg] = useState<Org | null>(null);
  const [filter, setFilter] = useState<"all" | OrgStatus>("all");
  const [search, setSearch] = useState("");

  const handleProvisionSchema = (org: Org) => {
    const warning = org.schema_status === "failed"
      ? `Retry schema creation for "${org.name}"? It'll be briefly put into maintenance mode (its users see a short "being upgraded" message) while this runs, then come back to exactly how it is now.`
      : `Create a dedicated database schema for "${org.name}"? It'll be briefly put into maintenance mode (its users see a short "being upgraded" message) while this runs — usually a few seconds — then come back to exactly how it is now.`;
    if (!confirm(warning)) return;
    setProvisioningId(org.id);
    provisionSchema.mutate(org.id, {
      onSuccess: (result) => {
        setProvisioningId(null);
        if (result.ok) {
          toastSuccess(`Schema created for "${org.name}" — all ${result.tables.length} tables copied and verified.`);
        } else {
          const mismatched = result.tables.filter((t) => !t.ok).length;
          toastErrorMessage(
            mismatched > 0
              ? `${mismatched} table(s) didn't match after copy — nothing was committed, "${org.name}" is unchanged and safe to retry.`
              : result.error ?? "Schema provisioning failed — safe to retry.",
          );
        }
      },
      onError: (e) => {
        setProvisioningId(null);
        toastError(e, "Couldn't create the schema — try again.");
      },
    });
  };

  const counts = useMemo(
    () => ({
      total: orgs?.length ?? 0,
      active: orgs?.filter((o) => o.status === "active").length ?? 0,
      trial: orgs?.filter((o) => o.status === "trial").length ?? 0,
      suspended: orgs?.filter((o) => o.status === "suspended").length ?? 0,
    }),
    [orgs]
  );

  const shown = useMemo(() => {
    let list = orgs ?? [];
    if (filter !== "all") list = list.filter((o) => o.status === filter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((o) => o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q));
    }
    return list;
  }, [orgs, filter, search]);

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-head text-xl text-ink">Organizations</h1>
          <p className="mt-0.5 text-sm text-ink-faint">Every customer org on the platform — create, edit, suspend, or remove.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 w-52 pl-8 text-xs" />
          </div>
          <Bell className="h-4.5 w-4.5 text-ink-soft" />
        </div>
      </div>

      <div className="mb-6 flex gap-3">
        <StatCard label="Total organizations" value={counts.total} />
        <StatCard label="Active" value={counts.active} />
        <StatCard label="On trial" value={counts.trial} />
        <StatCard label="Suspended" value={counts.suspended} />
      </div>

      <div className="mb-4 flex items-center justify-between">
        <div className="flex gap-1.5">
          {statusFilters.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                filter === f.id ? "bg-ink text-white" : "border border-line text-ink-soft hover:bg-line-soft"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New organization
        </Button>
      </div>

      {isLoading && <p className="text-sm text-ink-faint">Loading organizations…</p>}
      {isError && <p className="text-sm text-danger">Couldn&apos;t load organizations — is the backend running?</p>}

      <div className="flex flex-col gap-2">
        {shown.map((org) => {
          const trialing = org.status === "trial" && !!org.trial_ends_at;
          const left = trialing ? daysLeft(org.trial_ends_at!) : null;
          return (
            <div
              key={org.id}
              onClick={() => setViewingOrg(org)}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-surface p-4 hover:border-line-strong"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
                <Building2 className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink">{org.name}</span>
                  <span className="text-[11px] text-ink-faint">({org.slug})</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${statusStyle[org.status]}`}>{org.status}</span>
                  <span className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] font-medium text-ink-soft">{planLabel[org.plan]}</span>
                  {org.deletion_requested_at && (
                    <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger">
                      {org.deletion_approved_at ? "Deletion approved" : "Deletion requested"}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-3 text-xs text-ink-faint">
                  <span>{org.admin_name ? `${org.admin_name} · ${org.admin_email}` : "No Org Admin"}</span>
                  <span className="flex items-center gap-1"><UsersIcon className="h-3 w-3" /> {org.user_count}/{org.user_limit} seats</span>
                  {trialing && (
                    <span className="flex items-center gap-1 text-amber">
                      <CalendarClock className="h-3 w-3" />
                      {left! > 0 ? `${left} day${left === 1 ? "" : "s"} left` : "Trial ended"} · valid till {formatDate(org.trial_ends_at!)}
                    </span>
                  )}
                  {!trialing && <span>since {formatDate(org.created_at)}</span>}
                </div>
              </div>

              <select
                value={org.status}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const next = e.target.value as OrgStatus;
                  if (next === "suspended") {
                    const countdownNote = org.deletion_approved_at
                      ? ""
                      : " This also starts a 15-day countdown after which it becomes eligible for permanent deletion (shown in Edit organization) — it won't delete anything by itself.";
                    if (!confirm(`Suspend "${org.name}"? Every active session in this org is ended immediately; no data is deleted.${countdownNote}`)) return;
                  }
                  if (next === "active" && org.status === "suspended" && org.deletion_approved_at) {
                    const requestNote = org.deletion_requested_at ? " and clears the pending deletion request" : "";
                    if (!confirm(`Reactivate "${org.name}"? This cancels its deletion countdown${requestNote} — a later suspend starts a fresh 15 days.`)) return;
                  }
                  updateStatus.mutate({ id: org.id, status: next });
                }}
                className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs capitalize outline-none focus-visible:border-primary"
              >
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="suspended">Suspended</option>
              </select>

              {org.schema_status === "ready" && (
                <span
                  title={`Dedicated schema: ${org.schema_name}`}
                  className="flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1.5 text-[11px] font-medium text-success"
                >
                  <Database className="h-3 w-3" /> Schema ready
                </span>
              )}
              {org.schema_status === "provisioning" && (
                <span className="flex items-center gap-1 rounded-full bg-line-soft px-2.5 py-1.5 text-[11px] font-medium text-ink-soft">
                  <Loader2 className="h-3 w-3 animate-spin" /> Provisioning…
                </span>
              )}
              {(org.schema_status === "pending" || org.schema_status === "failed") && (
                <Button
                  size="sm"
                  variant={org.schema_status === "failed" ? "destructive" : "secondary"}
                  title={org.schema_status === "failed" ? "A previous attempt didn't finish — retry" : "Create a dedicated database schema for this org"}
                  disabled={provisioningId === org.id}
                  onClick={(e) => { e.stopPropagation(); handleProvisionSchema(org); }}
                >
                  {provisioningId === org.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : org.schema_status === "failed" ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Database className="h-3.5 w-3.5" />
                  )}
                  {org.schema_status === "failed" ? "Retry schema" : "Create schema"}
                </Button>
              )}

              <Button size="icon" variant="ghost" title="View details" onClick={(e) => { e.stopPropagation(); setViewingOrg(org); }}>
                <Eye className="h-3.5 w-3.5 text-ink-soft" />
              </Button>
              <Button size="icon" variant="ghost" title="Edit" onClick={(e) => { e.stopPropagation(); setEditingOrg(org); }}>
                <Pencil className="h-3.5 w-3.5 text-ink-soft" />
              </Button>
            </div>
          );
        })}
        {shown.length === 0 && !isLoading && <p className="text-sm text-ink-faint">No organizations match this view.</p>}
      </div>

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditOrgDialog org={editingOrg} onOpenChange={(v) => !v && setEditingOrg(null)} />
      <OrgDetailDrawer key={viewingOrg?.id ?? "none"} org={viewingOrg} defaultTab="overview" onClose={() => setViewingOrg(null)} />
    </div>
  );
}
