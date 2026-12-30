"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { CourseGroupAdmin } from "@/lib/types";

/** Org-wide Course Groups page — GET/POST/PATCH/DELETE
 * /api/v1/course-groups. Distinct from use-courses.ts's own
 * useCourseGroups(courseId)/useCreateCourseGroup(courseId)/etc (the
 * per-course "Groups" tab, untouched) — these instead list/create/
 * assign/delete across every group in the org regardless of which
 * course, if any, it's currently assigned to. */
export function useCourseGroupsAdmin() {
  return useQuery({
    queryKey: ["course-groups-admin"],
    queryFn: () => api.get<CourseGroupAdmin[]>("/api/v1/course-groups"),
  });
}

export function useCreateCourseGroupAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; course_id?: string | null; member_user_ids?: string[]; due_at?: string | null }) =>
      api.post<CourseGroupAdmin>("/api/v1/course-groups", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["course-groups-admin"] }),
  });
}

/** Assign this group to a course (course_id set), or unassign it back
 * to independent (course_id: null). */
export function useAssignCourseGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, course_id }: { id: string; course_id: string | null }) =>
      api.patch<CourseGroupAdmin>(`/api/v1/course-groups/${id}/assign`, { course_id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["course-groups-admin"] }),
  });
}

export function useDeleteCourseGroupAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/course-groups/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["course-groups-admin"] }),
  });
}
