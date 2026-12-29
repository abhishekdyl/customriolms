"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type {
  BroadcastPreview, BroadcastResult, BroadcastTarget, EmailLogEntry, EmailLogPage, EmailLook, LookSettings,
  NotifTemplate, ReminderRule, SmtpSettings, SmtpStatus, TemplateCategory,
  WhatsAppLogEntry, WhatsAppLogPage, WhatsAppSettings, WhatsAppTemplate,
} from "@/lib/notifications";

const base = "/api/v1/notifications";

type TemplateBody = {
  name: string; subject: string; greeting: string; body: string;
  button_label: string; button_url: string; below_button_text: string; look_override: EmailLook | null;
  category: TemplateCategory;
};

// ----- templates
export function useTemplates() {
  return useQuery({ queryKey: ["notif-templates"], queryFn: () => api.get<NotifTemplate[]>(`${base}/templates`) });
}
export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: TemplateBody) => api.post<NotifTemplate>(`${base}/templates`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-templates"] }),
  });
}
export function useUpdateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...b }: TemplateBody & { id: string }) => api.patch<NotifTemplate>(`${base}/templates/${id}`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-templates"] }),
  });
}
export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base}/templates/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-templates"] }),
  });
}
/** The editor's live preview pane — renders this org's actual Look/
 * branding around the template's SAVED fields, with any draft_* override
 * applied just for this render (nothing is persisted), so the preview
 * reflects unsaved edits without saving on every keystroke. */
export function usePreviewTemplate() {
  return useMutation({
    mutationFn: ({ id, sample, draft }: {
      id: string; sample?: Record<string, string>;
      draft?: { greeting?: string; body?: string; button_label?: string; button_url?: string; below_button_text?: string; look_override?: EmailLook | null };
    }) =>
      api.post<{ html: string }>(`${base}/templates/${id}/preview`, {
        sample: sample ?? {},
        draft_greeting: draft?.greeting, draft_body: draft?.body, draft_button_label: draft?.button_label,
        draft_button_url: draft?.button_url,
        draft_below_button_text: draft?.below_button_text, draft_look_override: draft?.look_override,
      }),
  });
}

// ----- Look (email layout/branding)
export function useLookSettings() {
  return useQuery({ queryKey: ["notif-look"], queryFn: () => api.get<LookSettings>(`${base}/look`) });
}
export function useSaveLookSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { email_look: EmailLook; closing_lines: string }) => api.patch<LookSettings>(`${base}/look`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-look"] }),
  });
}

// ----- rules
type RuleBody = Omit<ReminderRule, "id">;
export function useRules() {
  return useQuery({ queryKey: ["notif-rules"], queryFn: () => api.get<ReminderRule[]>(`${base}/rules`) });
}
export function useCreateRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: RuleBody) => api.post<ReminderRule>(`${base}/rules`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-rules"] }),
  });
}
export function useUpdateRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...b }: ReminderRule) => api.patch<ReminderRule>(`${base}/rules/${id}`, b),
    // optimistic so toggles/selects feel instant
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ["notif-rules"] });
      const prev = qc.getQueryData<ReminderRule[]>(["notif-rules"]);
      qc.setQueryData<ReminderRule[]>(["notif-rules"], (old) => old?.map((r) => (r.id === next.id ? next : r)));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(["notif-rules"], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ["notif-rules"] }),
  });
}
export function useDeleteRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base}/rules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-rules"] }),
  });
}

// ----- smtp
export function useSmtp() {
  return useQuery({ queryKey: ["notif-smtp"], queryFn: () => api.get<SmtpSettings>(`${base}/smtp`) });
}
export function useSaveSmtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Omit<SmtpSettings, "has_password" | "fallback_status"> & { password?: string }) => api.patch<SmtpSettings>(`${base}/smtp`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-smtp"] }),
  });
}
export function useTestSmtp() {
  return useMutation({ mutationFn: (to_addr?: string) => api.post<{ ok: boolean; detail: string }>(`${base}/smtp/test`, { to_addr: to_addr ?? "" }) });
}
export function useRequestPlatformFallback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<SmtpSettings>(`${base}/smtp/request-platform-fallback`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-smtp"] }),
  });
}
export function useSmtpStatus() {
  return useQuery({ queryKey: ["notif-smtp-status"], queryFn: () => api.get<SmtpStatus>(`${base}/smtp/status`) });
}

export interface EmailLogFilters {
  status?: string; search?: string; date_from?: string; date_to?: string; page?: number; page_size?: number;
}
function buildEmailLogQuery(f: EmailLogFilters): string {
  const params = new URLSearchParams();
  if (f.status) params.set("status", f.status);
  if (f.search) params.set("search", f.search);
  if (f.date_from) params.set("date_from", f.date_from);
  if (f.date_to) params.set("date_to", f.date_to);
  if (f.page) params.set("page", String(f.page));
  if (f.page_size) params.set("page_size", String(f.page_size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
export function useEmailLog(filters: EmailLogFilters) {
  return useQuery({
    queryKey: ["notif-email-log", filters],
    queryFn: () => api.get<EmailLogPage>(`${base}/smtp/log${buildEmailLogQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}
export async function fetchEmailLogForExport(filters: Omit<EmailLogFilters, "page" | "page_size">): Promise<EmailLogEntry[]> {
  return api.get<EmailLogEntry[]>(`${base}/smtp/log/export${buildEmailLogQuery(filters)}`);
}
export function useBulkDeleteEmailLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.post<{ deleted_count: number }>(`${base}/smtp/log/bulk-delete`, { ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-email-log"] }),
  });
}

// ----- WhatsApp -----
export function useWhatsAppSettings() {
  return useQuery({ queryKey: ["notif-whatsapp"], queryFn: () => api.get<WhatsAppSettings>(`${base}/whatsapp`) });
}
export function useSaveWhatsAppSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { enabled: boolean; api_key?: string; from_number: string }) => api.patch<WhatsAppSettings>(`${base}/whatsapp`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-whatsapp"] }),
  });
}
export function useTestWhatsApp() {
  return useMutation({ mutationFn: () => api.post<{ ok: boolean; detail: string }>(`${base}/whatsapp/test`, {}) });
}
export function useWhatsAppTemplates() {
  return useQuery({ queryKey: ["notif-whatsapp-templates"], queryFn: () => api.get<WhatsAppTemplate[]>(`${base}/whatsapp/templates`) });
}
export function useSaveWhatsAppTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: WhatsAppTemplate) => api.patch<WhatsAppTemplate>(`${base}/whatsapp/templates`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-whatsapp-templates"] }),
  });
}
export interface WhatsAppLogFilters {
  status?: string; search?: string; date_from?: string; date_to?: string; page?: number; page_size?: number;
}
function buildWhatsAppLogQuery(f: WhatsAppLogFilters): string {
  const params = new URLSearchParams();
  if (f.status) params.set("status", f.status);
  if (f.search) params.set("search", f.search);
  if (f.date_from) params.set("date_from", f.date_from);
  if (f.date_to) params.set("date_to", f.date_to);
  if (f.page) params.set("page", String(f.page));
  if (f.page_size) params.set("page_size", String(f.page_size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
export function useWhatsAppLog(filters: WhatsAppLogFilters) {
  return useQuery({
    queryKey: ["notif-whatsapp-log", filters],
    queryFn: () => api.get<WhatsAppLogPage>(`${base}/whatsapp/log${buildWhatsAppLogQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}
export async function fetchWhatsAppLogForExport(filters: Omit<WhatsAppLogFilters, "page" | "page_size">): Promise<WhatsAppLogEntry[]> {
  return api.get<WhatsAppLogEntry[]>(`${base}/whatsapp/log/export${buildWhatsAppLogQuery(filters)}`);
}
export function useBulkDeleteWhatsAppLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.post<{ deleted_count: number }>(`${base}/whatsapp/log/bulk-delete`, { ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notif-whatsapp-log"] }),
  });
}

// ----- WhatsApp broadcast (Course Launch / Webinar "Notify via WhatsApp") -----
export function usePreviewCourseLaunch(courseId: string) {
  return useMutation({ mutationFn: (b: BroadcastTarget) => api.post<BroadcastPreview>(`/api/v1/courses/${courseId}/notify-whatsapp/preview`, b) });
}
export function useSendCourseLaunch(courseId: string) {
  return useMutation({ mutationFn: (b: BroadcastTarget) => api.post<BroadcastResult>(`/api/v1/courses/${courseId}/notify-whatsapp`, b) });
}
export function usePreviewWebinarNotify(liveClassId: string) {
  return useMutation({ mutationFn: (b: BroadcastTarget) => api.post<BroadcastPreview>(`/api/v1/live-classes/${liveClassId}/notify-whatsapp/preview`, b) });
}
export function useSendWebinarNotify(liveClassId: string) {
  return useMutation({ mutationFn: (b: BroadcastTarget) => api.post<BroadcastResult>(`/api/v1/live-classes/${liveClassId}/notify-whatsapp`, b) });
}
