"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { CourseField, CourseFieldType } from "@/lib/types";

/** Org Admin's course field definitions — GET/POST/PATCH/DELETE
 * /api/v1/org-course-fields. Same shape/convention as
 * use-profile-fields.ts, just for courses instead of users — a value
 * for each is collected inline on the Add Course form (see
 * CourseCreate.custom_fields) rather than through its own separate
 * value-editing endpoint, since (unlike a user's profile) a course has
 * no "owner" who'd come back to fill these in later. */
export function useCourseFields() {
  return useQuery({
    queryKey: ["org-course-fields"],
    queryFn: () => api.get<CourseField[]>("/api/v1/org-course-fields"),
  });
}

export function useCreateCourseField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { shortname: string; name: string; field_type: CourseFieldType; options?: string[]; required?: boolean }) =>
      api.post<CourseField>("/api/v1/org-course-fields", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["org-course-fields"] }),
  });
}

export function useUpdateCourseField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; options?: string[]; required?: boolean; sortorder?: number }) =>
      api.patch<CourseField>(`/api/v1/org-course-fields/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["org-course-fields"] }),
  });
}

export function useDeleteCourseField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/org-course-fields/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["org-course-fields"] }),
  });
}
