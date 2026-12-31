"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type {
  Assessment, AssessmentAssignment, AssessmentAssignmentInput, AssessmentInput, AssessmentSummary,
  Attempt, AttemptSummary, GradeAnswerInput,
} from "@/lib/types";

// ---------- Assessment (Phase 1) ----------

export function useAssessments() {
  return useQuery({ queryKey: ["assessments"], queryFn: () => api.get<AssessmentSummary[]>("/api/v1/assessments") });
}

export function useAssessment(id: string | null) {
  return useQuery({
    queryKey: ["assessments", id],
    queryFn: () => api.get<Assessment>(`/api/v1/assessments/${id}`),
    enabled: !!id,
  });
}

export function useCreateAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AssessmentInput) => api.post<Assessment>("/api/v1/assessments", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments"] }),
  });
}

export function useUpdateAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: AssessmentInput }) => api.put<Assessment>(`/api/v1/assessments/${id}`, body),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["assessments"] });
      qc.invalidateQueries({ queryKey: ["assessments", data.id] });
    },
  });
}

export function usePublishAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Assessment>(`/api/v1/assessments/${id}/publish`),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["assessments"] });
      qc.invalidateQueries({ queryKey: ["assessments", data.id] });
    },
  });
}

export function useArchiveAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Assessment>(`/api/v1/assessments/${id}/archive`),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["assessments"] });
      qc.invalidateQueries({ queryKey: ["assessments", data.id] });
    },
  });
}

export function useDeleteAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/v1/assessments/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments"] }),
  });
}

export function useImportQuestionsFromBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assessmentId, bankQuestionIds }: { assessmentId: string; bankQuestionIds: string[] }) =>
      api.post<Assessment>(`/api/v1/assessments/${assessmentId}/import-from-bank`, bankQuestionIds),
    onSuccess: (data) => qc.invalidateQueries({ queryKey: ["assessments", data.id] }),
  });
}

// ---------- Assignment (Phase 2) ----------

export function useAssignments(assessmentId: string | null) {
  return useQuery({
    queryKey: ["assessments", assessmentId, "assignments"],
    queryFn: () => api.get<AssessmentAssignment[]>(`/api/v1/assessments/${assessmentId}/assignments`),
    enabled: !!assessmentId,
  });
}

export function useCreateAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assessmentId, body }: { assessmentId: string; body: AssessmentAssignmentInput }) =>
      api.post<AssessmentAssignment>(`/api/v1/assessments/${assessmentId}/assignments`, body),
    onSuccess: (data) => qc.invalidateQueries({ queryKey: ["assessments", data.assessment_id, "assignments"] }),
  });
}

export function useUpdateAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: AssessmentAssignmentInput }) =>
      api.put<AssessmentAssignment>(`/api/v1/assessment-assignments/${id}`, body),
    onSuccess: (data) => qc.invalidateQueries({ queryKey: ["assessments", data.assessment_id, "assignments"] }),
  });
}

export function usePublishAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<AssessmentAssignment>(`/api/v1/assessment-assignments/${id}/publish`),
    onSuccess: (data) => qc.invalidateQueries({ queryKey: ["assessments", data.assessment_id, "assignments"] }),
  });
}

export function useDeleteAssignment() {
  const qc = useQueryClient();
  return useMutation({
    // No assessment_id to scope the invalidation by (204 No Content) —
    // the caller passes it through so both list queries get refreshed,
    // same two-arg convention as useDeleteModule elsewhere.
    mutationFn: ({ id }: { id: string; assessmentId: string }) => api.delete<void>(`/api/v1/assessment-assignments/${id}`),
    onSuccess: (_void, vars) => qc.invalidateQueries({ queryKey: ["assessments", vars.assessmentId, "assignments"] }),
  });
}

// ---------- Attempts & Submissions (Phase 3, admin side only — the
// learner-facing start/autosave/submit/mine/eligibility endpoints are
// Phase 5 work) ----------

export function useAttemptsForAssignment(assignmentId: string | null) {
  return useQuery({
    queryKey: ["assessment-attempts", "by-assignment", assignmentId],
    queryFn: () => api.get<AttemptSummary[]>(`/api/v1/assessment-attempts/by-assignment/${assignmentId}`),
    enabled: !!assignmentId,
  });
}

export function useAttempt(id: string | null) {
  return useQuery({
    queryKey: ["assessment-attempts", id],
    queryFn: () => api.get<Attempt>(`/api/v1/assessment-attempts/${id}`),
    enabled: !!id,
  });
}

export function useGradePendingAnswers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ attemptId, grades }: { attemptId: string; grades: GradeAnswerInput[] }) =>
      api.post<Attempt>(`/api/v1/assessment-attempts/${attemptId}/grade`, grades),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["assessment-attempts", data.id] });
      qc.invalidateQueries({ queryKey: ["assessment-attempts", "by-assignment", data.assignment_id] });
    },
  });
}
