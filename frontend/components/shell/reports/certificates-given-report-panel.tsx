"use client";
import { useState } from "react";
import { useUsers } from "@/lib/hooks/use-users";
import { useCertificatesGivenReport } from "@/lib/hooks/use-admin-reports";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { ExportButtons } from "./export-buttons";
import type { ExportCell } from "@/lib/report-export";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

export function CertificatesGivenReportPanel() {
  const str = useStr();
  const { data: users } = useUsers();
  const [userId, setUserId] = useState("");
  const { data: rows, isLoading } = useCertificatesGivenReport(userId || null);

  const headers = [
    str("certificates_given.col_learner"), "Email", str("certificates_given.col_course"),
    str("certificates_given.col_issued_at"), str("certificates_given.col_code"),
  ];
  const exportRows: ExportCell[][] = (rows ?? []).map((r) => [
    r.name, r.email, r.course_title, new Date(r.issued_at).toLocaleDateString(), r.code,
  ]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-ink-faint">{str("all_reports.user_filter_label")}</span>
          <select
            value={userId} onChange={(e) => setUserId(e.target.value)}
            className="h-10 w-56 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("all_reports.all_users_option")}</option>
            {users?.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
          </select>
        </label>
        {!!rows?.length && (
          <ExportButtons filename="certificates-given" sheetName="Certificates given" headers={headers} rows={exportRows} />
        )}
      </div>

      {isLoading && <p className="text-[12.5px] text-ink-faint">{str("all_reports.loading")}</p>}
      {rows && (
        <div className="overflow-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="bg-line-soft text-[11px] text-ink-faint">
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("certificates_given.col_learner")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("certificates_given.col_course")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("certificates_given.col_issued_at")}</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">{str("certificates_given.col_code")}</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr><td colSpan={4} className="px-3 py-6 text-center text-ink-faint">{str("certificates_given.no_rows")}</td></tr>
              )}
              {rows.map((r, i) => (
                <tr key={`${r.user_id}-${r.code}-${i}`} className="border-t border-line-soft">
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink">
                    {r.name}
                    <div className="text-[11px] text-ink-faint">{r.email}</div>
                  </td>
                  <td className="px-3 py-2.5 text-ink-soft">{r.course_title}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{new Date(r.issued_at).toLocaleDateString()}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-soft">{r.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
