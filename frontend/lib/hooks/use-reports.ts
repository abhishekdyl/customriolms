"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Reports } from "@/lib/types";

/** The whole Reports & Analytics page in one call — org-wide (or, for a
 * Team Lead, every team they manage — by default every team in the
 * org) overview numbers, a per-course performance table, and a short
 * activity trend. Pass teamId to pull just one specific team's own
 * report instead (a Team Lead managing several teams, picking one). */
export function useReports(days: number = 14, teamId?: string | null) {
  return useQuery({
    queryKey: ["reports", days, teamId ?? null],
    queryFn: () => api.get<Reports>(`/api/v1/reports?days=${days}${teamId ? `&team_id=${teamId}` : ""}`),
  });
}
