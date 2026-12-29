"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { BrandingUploadSlot, OrgBranding, OrgBrandingUpdate } from "@/lib/branding";

const BRANDING_KEY = ["orgs", "me", "branding"];

export function useBranding() {
  return useQuery({ queryKey: BRANDING_KEY, queryFn: () => api.get<OrgBranding>("/api/v1/orgs/me/branding") });
}

export function useUpdateBranding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: OrgBrandingUpdate) => api.patch<OrgBranding>("/api/v1/orgs/me/branding", body),
    onSuccess: (data) => qc.setQueryData(BRANDING_KEY, data),
  });
}

/** Any of the 7 Branding-page upload buttons (dark-mode logo, favicon,
 * custom font, sign-in/registration banners for computer + phone) —
 * same multipart-not-JSON pattern as useUploadOrgLogo. */
export function useUploadBrandingAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slot, file }: { slot: BrandingUploadSlot; file: File }) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<OrgBranding>(`/api/v1/orgs/me/branding/upload/${slot}`, form);
    },
    onSuccess: (data) => qc.setQueryData(BRANDING_KEY, data),
  });
}

export function useDeleteBrandingAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slot: BrandingUploadSlot) => api.delete<OrgBranding>(`/api/v1/orgs/me/branding/upload/${slot}`),
    onSuccess: (data) => qc.setQueryData(BRANDING_KEY, data),
  });
}
