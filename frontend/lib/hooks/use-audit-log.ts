"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { AuditLogEntry, AuditLogPage } from "@/lib/types";

export interface AuditLogFilters {
  /** Action family, e.g. "course" or "user" — the page's "What" dropdown. */
  action?: string;
  /** Matches actor name, entity name, or detail text — the page's Search box. */
  search?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

function buildQuery(filters: AuditLogFilters): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.search) params.set("search", filters.search);
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.page_size) params.set("page_size", String(filters.page_size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** "Kisne kya badla, kab" — every course create/publish/update/delete and
 * user role change in this org, newest first, paginated, with the
 * Search/What/From/To filters. Org Admin only. */
export function useAuditLog(filters: AuditLogFilters) {
  return useQuery({
    queryKey: ["audit-log", filters],
    queryFn: () => api.get<AuditLogPage>(`/api/v1/audit-log${buildQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

/** Everything the current filters match (ignores page/page_size), for
 * the "Download Excel" button to turn into a CSV client-side. */
export async function fetchAuditLogForExport(filters: Omit<AuditLogFilters, "page" | "page_size">): Promise<AuditLogEntry[]> {
  return api.get<AuditLogEntry[]>(`/api/v1/audit-log/export${buildQuery(filters)}`);
}

/** Permanently deletes the checkbox-selected rows. Requires the separate
 * audit_log.delete capability — see backend's audit_log_service.bulk_delete
 * docstring for why this is a deliberate exception to the log's usual
 * "nothing here can be edited or deleted" rule. */
export function useBulkDeleteAuditLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.post<{ deleted_count: number }>("/api/v1/audit-log/bulk-delete", { ids }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["audit-log"] }),
  });
}
