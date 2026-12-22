"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Org, OrgPayment, OrgPlan, OrgStatus, PlatformSettings, PlatformStatus, SchemaProvisionResult, SuperAdmin } from "@/lib/types";

export function useOrgs() {
  return useQuery({ queryKey: ["orgs"], queryFn: () => api.get<Org[]>("/api/v1/orgs") });
}

/** Billing & Payments history for one org — powers the org-detail
 * drawer shared by the Organizations and Subscriptions pages. `enabled`
 * so it only fires once a drawer is actually open for a real org. */
export function useOrgPayments(orgId: string | null) {
  return useQuery({
    queryKey: ["orgs", orgId, "payments"],
    queryFn: () => api.get<OrgPayment[]>(`/api/v1/orgs/${orgId}/payments`),
    enabled: !!orgId,
  });
}

export function useMyOrg(enabled: boolean = true) {
  // Any authenticated user can read their own org's basics — this is what
  // the Users & Access page uses for the seat-limit banner, the domain
  // restriction copy on the invite form, and the org slug for the QR/join link.
  // `enabled` lets Super Admin (not a member of any customer org) skip this
  // call entirely rather than hitting a 404/wrong-org response.
  return useQuery({ queryKey: ["orgs", "me"], queryFn: () => api.get<Org>("/api/v1/orgs/me"), enabled });
}

export function useUpdateMyOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      name?: string; slug?: string; industry?: string; timezone?: string; contact_email?: string | null; allow_custom_username?: boolean;
      default_module_points?: number; default_course_points?: number; default_perfect_quiz_points?: number;
      referral_points?: number;
      razorpay_key_id?: string; razorpay_key_secret?: string; razorpay_webhook_secret?: string;
      gstin?: string; billing_address?: string; city?: string; pincode?: string; country?: string; billing_state?: string;
      bbb_server_url?: string; bbb_shared_secret?: string; zoom_account_id?: string; zoom_client_id?: string; zoom_client_secret?: string;
      allowed_domains?: string[];
    }) => api.patch<Org>("/api/v1/orgs/me", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs", "me"] }),
  });
}

/** Org Settings' "Upload logo" button — multipart, not JSON, so this
 * bypasses api.patch's usual JSON body in favor of FormData (same
 * pattern the course cover-image upload uses). */
export function useUploadOrgLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<Org>("/api/v1/orgs/me/logo", form);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs", "me"] }),
  });
}

export function useDeleteOrgLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<Org>("/api/v1/orgs/me/logo"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs", "me"] }),
  });
}

/** Org Settings' single danger-zone "Deactivate / Delete organization"
 * button — see orgs.py's request_org_deletion. Sends a request to the
 * Super Admin; doesn't suspend the org by itself, that only happens
 * once the Super Admin approves (at which point every session,
 * including this admin's own, ends). */
export function useRequestOrgDeletion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) => api.post<Org>("/api/v1/orgs/me/request-deletion", { note: note || null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs", "me"] }),
  });
}

/** Lets the Org Admin back out of their own request before a Super Admin
 * has approved it. */
export function useCancelOrgDeletionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<Org>("/api/v1/orgs/me/cancel-deletion-request"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs", "me"] }),
  });
}

export function useCreateOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { org_name: string; plan: OrgPlan; admin_name: string; admin_email: string; admin_password: string }) =>
      api.post<Org>("/api/v1/orgs", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

export function useUpdateOrgStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrgStatus }) =>
      api.patch<Org>(`/api/v1/orgs/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

/** Organizations page's one-click "Create schema" button — runs the
 * full schema-per-tenant rollout (create schema + tables, copy &
 * verify this org's data, flip to READY) for one org in a single call.
 * The org is suspended (with a dedicated "being upgraded" message) for
 * however long this takes and restored after, success or failure —
 * see the backend's tenant_schema_service.provision_org_schema. Result
 * carries a per-table report; a failed attempt is always safe to retry
 * with this same mutation. */
export function useProvisionOrgSchema() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<SchemaProvisionResult>(`/api/v1/orgs/${id}/provision-schema`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

export function useUpdateOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; plan?: OrgPlan; user_limit?: number; course_limit?: number | null; allowed_domains?: string[] }) =>
      api.patch<Org>(`/api/v1/orgs/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

/** Super Admin editing this org's Org Admin (name/email/temporary
 * password) from the Organizations page — see orgs.py's
 * update_org_admin for why this needs its own endpoint rather than
 * /users/{id}/profile. Every field optional; omit what you're not
 * changing. */
export function useUpdateOrgAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; email?: string; password?: string }) =>
      api.patch<Org>(`/api/v1/orgs/${id}/admin`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

export function useDeleteOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/orgs/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

/** Super Admin's "confirm" step for a pending deletion request — also
 * immediately suspends the org and starts the 15-day cooling-off clock.
 * See orgs.py's approve_org_deletion. */
export function useApproveOrgDeletion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Org>(`/api/v1/orgs/${id}/approve-deletion`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

/** Denies a still-pending deletion request — the org was never touched. */
export function useRejectOrgDeletion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Org>(`/api/v1/orgs/${id}/reject-deletion`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

/** The Super Admin's only way to actually wipe an org's data — used both
 * for "force delete now" (right after approving) and for the "this org
 * has been suspended for a while, delete it?" prompt once the 15-day
 * cooling-off window has passed. Irreversible. */
export function useUrgentDeleteOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/orgs/${id}/urgent-delete`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}

export function usePlatformSettings() {
  return useQuery({ queryKey: ["platform-settings"], queryFn: () => api.get<PlatformSettings>("/api/v1/orgs/platform-settings") });
}

export function useUpdatePlatformSettings() {
  const qc = useQueryClient();
  return useMutation({
    // Partial — the backend merges only whatever's present (see
    // update_platform_settings), so a tab that only cares about one
    // field never clobbers what another tab last saved.
    mutationFn: (body: Partial<PlatformSettings>) => api.patch<PlatformSettings>("/api/v1/orgs/platform-settings", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      qc.invalidateQueries({ queryKey: ["platform-status"] });
    },
  });
}

export function useSuperAdmins() {
  return useQuery({ queryKey: ["super-admins"], queryFn: () => api.get<SuperAdmin[]>("/api/v1/orgs/super-admins") });
}

/** The Pilots tab's listing — every org that ever started the 15-day
 * free trial (see orgs.py's list_pilots), whatever its status now. An
 * org Super Admin created directly from Organizations never shows up
 * here (no trial_ends_at). */
export function usePilots() {
  return useQuery({ queryKey: ["pilots"], queryFn: () => api.get<Org[]>("/api/v1/orgs/pilots") });
}

/** Pilots tab's manual override — activates a trial/expired org without
 * a Razorpay payment (e.g. an offline deal). Invalidates both lists
 * since the org also still shows on Organizations once active. */
export function useActivateLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; plan: OrgPlan; user_limit?: number }) =>
      api.post<Org>(`/api/v1/orgs/${id}/activate-license`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pilots"] });
      qc.invalidateQueries({ queryKey: ["orgs"] });
    },
  });
}

/** Public, unauthenticated — safe to call before login (MaintenanceGate
 * uses it to decide whether to show the maintenance page at all) and on
 * every page while logged in (DebugBar uses it to decide whether to show
 * the debug banner). Polls periodically so a Super Admin flipping the
 * switch takes effect for everyone else without a refresh. */
/** Branding tab's "Upload logo" — same multipart pattern as
 * useUploadOrgLogo, just the platform-level endpoint/row. */
export function useUploadPlatformLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<PlatformSettings>("/api/v1/orgs/platform-settings/logo", form);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      qc.invalidateQueries({ queryKey: ["platform-status"] });
    },
  });
}

export function useDeletePlatformLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<PlatformSettings>("/api/v1/orgs/platform-settings/logo"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      qc.invalidateQueries({ queryKey: ["platform-status"] });
    },
  });
}

export function usePlatformStatus() {
  return useQuery({
    queryKey: ["platform-status"],
    queryFn: () => api.get<PlatformStatus>("/api/v1/orgs/platform-status"),
    retry: false,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}
