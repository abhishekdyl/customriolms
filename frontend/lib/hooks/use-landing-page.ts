"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { LandingPageBuilderData, LandingPageSection, LandingPageSectionType, PublicLandingPage } from "@/lib/types";

const KEY = ["orgs", "me", "landing-page"];

/** Org Admin's own builder view — Settings > Landing page. */
export function useMyLandingPage() {
  return useQuery({ queryKey: KEY, queryFn: () => api.get<LandingPageBuilderData>("/api/v1/orgs/me/landing-page") });
}

export function useSetLandingPageEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api.patch<LandingPageBuilderData>("/api/v1/orgs/me/landing-page", { enabled }),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

export function useAddLandingPageSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: LandingPageSectionType; data: Record<string, unknown> }) =>
      api.post<LandingPageSection>("/api/v1/orgs/me/landing-page/sections", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateLandingPageSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      api.patch<LandingPageSection>(`/api/v1/orgs/me/landing-page/sections/${id}`, { data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteLandingPageSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/orgs/me/landing-page/sections/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Drag-and-drop reorder — send every section id in its new top-to-bottom
 * order; the backend rejects anything that isn't exactly a reshuffle of
 * the current set. */
export function useReorderLandingPageSections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      api.post<LandingPageBuilderData>("/api/v1/orgs/me/landing-page/sections/reorder", { ordered_ids: orderedIds }),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

/** One upload per image field (gallery entries, team avatars, a hero
 * background, etc.) — each call returns its own fresh key, so uploading
 * a second image never overwrites the first. The builder stores the
 * returned `key` in the relevant "..._key" field of a section's data. */
export function useUploadLandingPageImage() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<{ key: string; url: string }>("/api/v1/orgs/me/landing-page/images", form);
    },
  });
}

/** Public, unauthenticated — what the bare /{org_slug} route renders.
 * 404s (handled by the caller) whenever there's nothing to show:
 * unknown org, landing page disabled, or never configured. */
export function usePublicLandingPage(orgSlug: string) {
  return useQuery({
    queryKey: ["landing-pages", orgSlug],
    queryFn: () => api.get<PublicLandingPage>(`/api/v1/landing-pages/${orgSlug}`),
    retry: false,
  });
}
