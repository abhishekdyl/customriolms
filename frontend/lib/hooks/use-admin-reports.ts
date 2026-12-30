"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { CertificateGivenRow, CourseProgressReport, ResourceUsedRow, SkillAchievementRow } from "@/lib/types";

/** Per-enrolled-learner status/module-completion/avg-score for one
 * course — courseId is required (the backend 422s without it, same as
 * this hook being `enabled` only once it's picked). teamId/groupId
 * narrow further, same precedence as useReports' own teamId. */
export function useCourseProgressReport(courseId: string | null, teamId?: string | null, groupId?: string | null) {
  return useQuery({
    queryKey: ["admin-reports", "course-progress", courseId, teamId ?? null, groupId ?? null],
    queryFn: () => {
      const params = new URLSearchParams({ course_id: courseId! });
      if (teamId) params.set("team_id", teamId);
      if (groupId) params.set("group_id", groupId);
      return api.get<CourseProgressReport>(`/api/v1/admin-reports/course-progress?${params}`);
    },
    enabled: !!courseId,
  });
}

/** Every certificate issued, newest first — userId narrows to one
 * learner's own certificates. */
export function useCertificatesGivenReport(userId?: string | null) {
  return useQuery({
    queryKey: ["admin-reports", "certificates-given", userId ?? null],
    queryFn: () => api.get<CertificateGivenRow[]>(`/api/v1/admin-reports/certificates-given${userId ? `?user_id=${userId}` : ""}`),
  });
}

/** Every WATCH/READ/SCORM module (org-wide, or one course), with how
 * many of its enrolled learners have actually opened it. */
export function useResourcesUsedReport(courseId?: string | null) {
  return useQuery({
    queryKey: ["admin-reports", "resources-used", courseId ?? null],
    queryFn: () => api.get<ResourceUsedRow[]>(`/api/v1/admin-reports/resources-used${courseId ? `?course_id=${courseId}` : ""}`),
  });
}

/** Per course, per enrolled learner, which of that course's tagged
 * skills they've achieved — courseId/teamId/groupId all optional. */
export function useSkillAchievementReport(courseId?: string | null, teamId?: string | null, groupId?: string | null) {
  return useQuery({
    queryKey: ["admin-reports", "skill-gaps", courseId ?? null, teamId ?? null, groupId ?? null],
    queryFn: () => {
      const params = new URLSearchParams();
      if (courseId) params.set("course_id", courseId);
      if (teamId) params.set("team_id", teamId);
      if (groupId) params.set("group_id", groupId);
      const qs = params.toString();
      return api.get<SkillAchievementRow[]>(`/api/v1/admin-reports/skill-gaps${qs ? `?${qs}` : ""}`);
    },
  });
}
