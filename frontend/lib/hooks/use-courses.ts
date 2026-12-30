"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type {
  AttemptOverride, AuditLogEntry, BulkEnrolColumnField, BulkEnrolResult, BulkUnenrolColumnField, BulkUnenrolResult,
  CalendarItem, Course, CourseExportFile,
  CourseGroup, CourseImportResult, CourseListItem, CourseModuleProgress, CourseSuspension, EnrolledLearner, Gradebook, Module,
  QuestionInput, QuizAttempt,
} from "@/lib/types";

export function useCourses() {
  return useQuery({ queryKey: ["courses"], queryFn: () => api.get<CourseListItem[]>("/api/v1/courses") });
}

export function useCourse(id: string) {
  return useQuery({
    queryKey: ["courses", id],
    queryFn: () => api.get<Course>(`/api/v1/courses/${id}`),
    enabled: !!id,
  });
}

export function useCreateCourse() {
  const qc = useQueryClient();
  return useMutation({
    // opens_at is mandatory (not nullable) — the backend requires a real
    // create/open date, today or later, and rejects a past one. closes_at
    // stays optional; when given, it must also not be in the past.
    mutationFn: (body: { title: string; category_id?: string | null; opens_at: string; closes_at?: string | null; custom_fields?: Record<string, string | null> }) =>
      api.post<Course>("/api/v1/courses", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

/** Deep-copies a course into a new one in the same org — same modules,
 * quiz questions, restrictions, groups, completion rules and real file
 * content, so it runs exactly like the original. Not copied:
 * assignment, group membership, due dates, learner progress. The new
 * course starts a draft. */
export function useDuplicateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courseId, title, categoryId }: { courseId: string; title?: string; categoryId?: string | null }) =>
      api.post<Course>(`/api/v1/courses/${courseId}/duplicate`, { title: title || null, category_id: categoryId ?? null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

/** Downloads a course's full configuration as a portable JSON file — for
 * moving it to a different org/environment. Real file content (videos,
 * docs, SCORM packages, the cover image) isn't included; see
 * CourseExportFile. */
export function useExportCourse() {
  return useMutation({
    mutationFn: (courseId: string) => api.get<CourseExportFile>(`/api/v1/courses/${courseId}/export`),
  });
}

/** Recreates a course from a file an earlier export produced — in this
 * org, as a new draft course. `warnings` in the result lists anything
 * that needs attention afterward (always: files to re-upload). */
export function useImportCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, categoryId }: { file: CourseExportFile; categoryId?: string | null }) =>
      api.post<CourseImportResult>("/api/v1/courses/import", { file, category_id: categoryId ?? null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

/** This course's own change history — every edit to the course itself
 * plus every module under it (content saves, file/SCORM replaces, quiz
 * questions, restrictions, deletes), newest first. The same rows as the
 * org-wide Audit Log, pre-filtered to this course. */
export function useCourseActivity(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "activity"],
    queryFn: () => api.get<AuditLogEntry[]>(`/api/v1/courses/${courseId}/activity`),
    enabled: !!courseId,
  });
}

/** Uploads/replaces the course's cover image. */
export function useUploadCourseCoverImage(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return api.upload<Course>(`/api/v1/courses/${courseId}/cover-image`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useRemoveCourseCoverImage(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`/api/v1/courses/${courseId}/cover-image`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useUpdateCourse(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Course>) => api.patch<Course>(`/api/v1/courses/${courseId}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useDeleteCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/courses/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

export function useAssignCourse(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { team_ids: string[]; user_ids: string[] }) => api.post<Course>(`/api/v1/courses/${courseId}/assign`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

/** Moodle-style CSV bulk enrolment — matches existing org users by
 * whichever of username/email a column is mapped to, merge-assigns them
 * to the course, and promotes any row mapped to role="teacher". Never
 * creates a new account (that's useBulkInvite's job). */
export function useBulkEnrolCourseCsv(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      file: File; separator: string; encoding: string; enclosure: string; mapping: BulkEnrolColumnField[];
    }) => {
      const formData = new FormData();
      formData.append("file", args.file);
      formData.append("separator", args.separator);
      formData.append("encoding", args.encoding);
      formData.append("enclosure", args.enclosure);
      formData.append("mapping", JSON.stringify(args.mapping));
      return api.upload<BulkEnrolResult>(`/api/v1/courses/${courseId}/bulk-enrol`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
    },
  });
}

/** The reverse of useBulkEnrolCourseCsv, same CSV/mapping shape — matches
 * existing org users by whichever of username/email a column is mapped
 * to, and removes every match's DIRECT enrolment from the course (a
 * participant only via their team, as admin, or as teacher is skipped;
 * see course_service.bulk_unenrol_from_csv). */
export function useBulkUnenrolCourseCsv(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      file: File; separator: string; encoding: string; enclosure: string; mapping: BulkUnenrolColumnField[];
    }) => {
      const formData = new FormData();
      formData.append("file", args.file);
      formData.append("separator", args.separator);
      formData.append("encoding", args.encoding);
      formData.append("enclosure", args.enclosure);
      formData.append("mapping", JSON.stringify(args.mapping));
      return api.upload<BulkUnenrolResult>(`/api/v1/courses/${courseId}/bulk-unenrol`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
    },
  });
}

/** Same endpoint as useAssignCourse, but the course is picked at mutate
 * time rather than fixed when the hook is created — for a dialog like
 * "My Team"'s Assign course picker, where the course isn't known until
 * the admin/lead selects one from a list. */
export function useAssignCourseToTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ course_id, team_id }: { course_id: string; team_id: string }) =>
      api.post<Course>(`/api/v1/courses/${course_id}/assign`, { team_ids: [team_id], user_ids: [] }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

export function useBulkAssignCourses() {
  const qc = useQueryClient();
  return useMutation({
    // No bulk-assign endpoint on the backend yet — this just calls the
    // existing single-course /assign once per selected course. Fine for
    // the handful of courses a bulk-select would realistically cover.
    mutationFn: async (body: { course_ids: string[]; team_ids: string[]; user_ids: string[] }) => {
      await Promise.all(
        body.course_ids.map((id) => api.post(`/api/v1/courses/${id}/assign`, { team_ids: body.team_ids, user_ids: body.user_ids }))
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
}

export function useAddModule(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; type?: string }) => api.post<Module>(`/api/v1/courses/${courseId}/modules`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useUpdateModule(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    // `questions` here is QuestionInput[] (what the PATCH endpoint
    // actually accepts), not Module["questions"] (QuizQuestion[], the GET
    // shape with a server id + presigned image_url) — see quiz-utils.ts.
    mutationFn: ({ moduleId, ...body }: { moduleId: string } & Omit<Partial<Module>, "questions"> & { questions?: QuestionInput[] }) =>
      api.patch<Module>(`/api/v1/courses/${courseId}/modules/${moduleId}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

/** Real file upload for a WATCH (video) or READ (PDF/DOC/PPT) module — the
 * returned Module carries a fresh presigned file_url, file_name, and
 * file_size_label straight from object storage. */
export function useUploadModuleFile(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ moduleId, file }: { moduleId: string; file: File }) => {
      const formData = new FormData();
      formData.append("file", file);
      return api.upload<Module>(`/api/v1/courses/${courseId}/modules/${moduleId}/upload`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

/** Uploads a SCORM 1.2/2004 .zip — the backend unpacks it and returns the
 * module with its launch path/version filled in. */
export function useUploadScormPackage(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ moduleId, file }: { moduleId: string; file: File }) => {
      const formData = new FormData();
      formData.append("file", file);
      return api.upload<Module>(`/api/v1/courses/${courseId}/modules/${moduleId}/scorm-upload`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useRemoveModuleFile(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (moduleId: string) => api.delete(`/api/v1/courses/${courseId}/modules/${moduleId}/file`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useDeleteModule(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (moduleId: string) => api.delete(`/api/v1/courses/${courseId}/modules/${moduleId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

export function useReorderModules(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (moduleIds: string[]) => api.post(`/api/v1/courses/${courseId}/modules/reorder`, { module_ids: moduleIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "activity"] });
    },
  });
}

/** Who's actually enrolled in a course — team + individual assignment
 * resolved into real learners, each with their own progress. */
export function useEnrolledLearners(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "enrolled"],
    queryFn: () => api.get<EnrolledLearner[]>(`/api/v1/courses/${courseId}/enrolled`),
    enabled: !!courseId,
  });
}

/** Promotes/demotes one Participants row between "teacher" and "learner" —
 * see backend course_service.set_participant_role. Invalidates both the
 * enrolled list (the row's own badge) and the course itself (its
 * teacher_user_ids, which gates the ratings tab and this very toggle). */
export function useSetParticipantRole(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, asRole }: { userId: string; asRole: "learner" | "teacher" }) =>
      api.patch(`/api/v1/courses/${courseId}/participants/${userId}/role`, { as_role: asRole }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
    },
  });
}

/** Participants list's single-row "Remove" action — see backend
 * course_service.remove_participant. Only unenrols from THIS course
 * (direct assignment and/or Teacher status, whichever the row had);
 * never deletes the user's account. */
export function useRemoveCourseParticipant(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.delete(`/api/v1/courses/${courseId}/participants/${userId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId] });
    },
  });
}

/** Suspends one Participants-list row (any role) from THIS course for a
 * period — see backend course_service.suspend_participant. suspendedFrom
 * defaults to now server-side if omitted; suspendedUntil left undefined
 * means indefinite, until useUnsuspendCourseParticipant ends it. */
export function useSuspendCourseParticipant(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, suspendedFrom, suspendedUntil }: { userId: string; suspendedFrom?: string; suspendedUntil?: string | null }) =>
      api.post<CourseSuspension>(`/api/v1/courses/${courseId}/participants/${userId}/suspend`, {
        suspended_from: suspendedFrom ?? null, suspended_until: suspendedUntil ?? null,
      }),
    onSuccess: (_r, { userId }) => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "participants", userId, "suspensions"] });
    },
  });
}

/** Ends whichever suspension is active right now for this participant on
 * this course — see backend course_service.end_suspension. The row
 * stays (for history), just with its end date set to now. */
export function useUnsuspendCourseParticipant(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.post<CourseSuspension | null>(`/api/v1/courses/${courseId}/participants/${userId}/unsuspend`, {}),
    onSuccess: (_r, userId) => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "participants", userId, "suspensions"] });
    },
  });
}

/** This one learner's full suspension history on this one course, most
 * recent first — see backend course_service.list_suspensions. */
export function useCourseParticipantSuspensions(courseId: string, userId: string | null) {
  return useQuery({
    queryKey: ["courses", courseId, "participants", userId, "suspensions"],
    queryFn: () => api.get<CourseSuspension[]>(`/api/v1/courses/${courseId}/participants/${userId}/suspensions`),
    enabled: !!courseId && !!userId,
  });
}

/** Every quiz submission on this course — pass or fail — with exactly what
 * each learner answered. Org Admin sees everyone; Team Lead sees only their
 * own team. From GET /courses/{id}/quiz-attempts. */
export function useQuizAttempts(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "quiz-attempts"],
    queryFn: () => api.get<QuizAttempt[]>(`/api/v1/courses/${courseId}/quiz-attempts`),
    enabled: !!courseId,
  });
}

/** Every learner anywhere on this course who's been granted extra quiz
 * attempts on top of their module's own retake_limit — see
 * ModuleAttemptOverride on the backend. */
export function useAttemptOverrides(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "attempt-overrides"],
    queryFn: () => api.get<AttemptOverride[]>(`/api/v1/courses/${courseId}/attempt-overrides`),
    enabled: !!courseId,
  });
}

/** Sets (Org Admin only) one learner's extra-attempts exception on one
 * quiz module — 0 revokes it. Independent of, and on top of, that
 * module's retake_enabled/retake_limit for everyone else. */
export function useSetAttemptOverride(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ moduleId, userId, extraAttempts }: { moduleId: string; userId: string; extraAttempts: number }) =>
      api.put<AttemptOverride>(`/api/v1/courses/${courseId}/modules/${moduleId}/attempt-overrides/${userId}`, { extra_attempts: extraAttempts }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses", courseId, "attempt-overrides"] }),
  });
}

/** The module-by-module completion matrix — every enrolled learner as a
 * row, every module as a column. Org Admin sees everyone; Team Lead sees
 * only their own team. From GET /courses/{id}/module-progress. */
export function useModuleProgress(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "module-progress"],
    queryFn: () => api.get<CourseModuleProgress>(`/api/v1/courses/${courseId}/module-progress`),
    enabled: !!courseId,
  });
}

/** The Moodle-style single weighted/aggregate course grade — every
 * QUIZ (and grade-required SCORM) module's best score, weighted and
 * averaged, plus the pass/fail cutoff. Org Admin sees everyone; Team
 * Lead sees only their own team. From GET /courses/{id}/gradebook. */
export function useGradebook(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "gradebook"],
    queryFn: () => api.get<Gradebook>(`/api/v1/courses/${courseId}/gradebook`),
    enabled: !!courseId,
  });
}

/** Sets (Org Admin only) one learner's personal due-date exception on
 * this course — on top of, and independent of, the course's own
 * closes_at for everyone else. due_at: null clears it, reverting that
 * learner back to the course default. */
export function useSetDueOverride(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, dueAt }: { userId: string; dueAt: string | null }) =>
      api.put(`/api/v1/courses/${courseId}/due-override/${userId}`, { due_at: dueAt }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] }),
  });
}

/** Every course assigned to the current learner, with their own
 * effective due date — backs the Calendar page's "what's due this
 * week" view. From GET /courses/calendar/mine. Learner-only. */
export function useMyCalendar() {
  return useQuery({
    queryKey: ["courses", "calendar", "mine"],
    queryFn: () => api.get<CalendarItem[]>("/api/v1/courses/calendar/mine"),
  });
}

/** Groups/cohorts inside one course — see CourseGroup's docstring.
 * Org Admin only. */
export function useCourseGroups(courseId: string) {
  return useQuery({
    queryKey: ["courses", courseId, "groups"],
    queryFn: () => api.get<CourseGroup[]>(`/api/v1/courses/${courseId}/groups`),
    enabled: !!courseId,
  });
}

export function useCreateCourseGroup(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; member_user_ids?: string[]; due_at?: string | null }) =>
      api.post<CourseGroup>(`/api/v1/courses/${courseId}/groups`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "groups"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
    },
  });
}

export function useUpdateCourseGroup(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, body }: { groupId: string; body: Partial<Pick<CourseGroup, "name" | "member_user_ids" | "due_at">> }) =>
      api.patch<CourseGroup>(`/api/v1/courses/${courseId}/groups/${groupId}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "groups"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
    },
  });
}

export function useDeleteCourseGroup(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => api.delete(`/api/v1/courses/${courseId}/groups/${groupId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses", courseId, "groups"] });
      qc.invalidateQueries({ queryKey: ["courses", courseId, "enrolled"] });
    },
  });
}
