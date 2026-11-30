"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { BuiltinRole, CapabilityGroup, CustomRole, RoleArchetype } from "@/lib/types";

/** Starting points for the "New role" form — Moodle calls this "use role
 * or archetype as start point". Picking one pre-fills the capability
 * checklist + scope; the admin then customizes freely from there. */
export function useRoleArchetypes() {
  return useQuery({
    queryKey: ["custom-roles", "archetypes"],
    queryFn: () => api.get<RoleArchetype[]>("/api/v1/custom-roles/archetypes"),
    staleTime: Infinity,
  });
}

/** The fixed catalog every custom role's capabilities are picked from —
 * grouped for the "Define role" checkbox list. Same for every org, so
 * it's fine to treat as effectively static (long staleTime). */
export function useCapabilityCatalog() {
  return useQuery({
    queryKey: ["custom-roles", "capabilities"],
    queryFn: () => api.get<CapabilityGroup[]>("/api/v1/custom-roles/capabilities"),
    staleTime: Infinity,
  });
}

export function useCustomRoles() {
  return useQuery({
    queryKey: ["custom-roles"],
    queryFn: () => api.get<CustomRole[]>("/api/v1/custom-roles"),
  });
}

export function useCreateCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; description: string; scope: "org" | "own_team"; capabilities: string[] }) =>
      api.post<CustomRole>("/api/v1/custom-roles", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["custom-roles"] }),
  });
}

export function useUpdateCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, ...body }: { roleId: string; name?: string; description?: string; scope?: "org" | "own_team"; capabilities?: string[] }) =>
      api.patch<CustomRole>(`/api/v1/custom-roles/${roleId}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["custom-roles"] }),
  });
}

export function useDeleteCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.delete(`/api/v1/custom-roles/${roleId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["custom-roles"] }),
  });
}

/** Team Lead and Learner's own editable capabilities — see
 * BuiltinRole's docstring. */
export function useBuiltinRoles() {
  return useQuery({
    queryKey: ["custom-roles", "builtin"],
    queryFn: () => api.get<BuiltinRole[]>("/api/v1/custom-roles/builtin"),
  });
}

export function useUpdateBuiltinRole() {
  const qc = useQueryClient();
  return useMutation({
    // capabilities: null resets this role back to its hardcoded default.
    mutationFn: ({ role, capabilities }: { role: "team_lead" | "learner"; capabilities: string[] | null }) =>
      api.patch<BuiltinRole>(`/api/v1/custom-roles/builtin/${role}`, { capabilities }),
    // The effective capability set can change for every existing
    // Team Lead/Learner session, and the Users & Access page shows
    // capabilities per user, so both need a refetch alongside the
    // roles list itself.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["custom-roles", "builtin"] });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });
}
