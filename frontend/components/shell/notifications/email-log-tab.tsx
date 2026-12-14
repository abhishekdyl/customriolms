"use client";
import { AlertCircle, CheckCircle2, MinusCircle } from "lucide-react";
import { useEmailLog } from "@/lib/hooks/use-notifications";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string) => resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
}

function StatusBadge({ status }: { status: "sent" | "failed" | "skipped" }) {
  const str = useStr();
  if (status === "sent") {
    return (
      <span className="flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-success">
        <CheckCircle2 size={11} /> {str("notifications.log_status_sent")}
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-danger">
        <AlertCircle size={11} /> {str("notifications.log_status_failed")}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-faint">
      <MinusCircle size={11} /> {str("notifications.log_status_not_sent")}
    </span>
  );
}

/** "Kis ko kab kaunsa mail gaya" — every password-reset, reminder, invite
 * and SMTP test send this org has triggered, newest first. */
export function EmailLogTab() {
  const { data: rows, isLoading } = useEmailLog();
  const str = useStr();
  const sourceLabel: Record<string, string> = {
    org: str("notifications.log_source_org"), platform: str("notifications.log_source_platform"), none: "—",
  };

  return (
    <div className="max-w-[720px]">
      <p className="mb-4 text-[11.5px] text-ink-faint">{str("notifications.log_desc_email")}</p>
      <div className="overflow-hidden rounded-[10px] border border-line">
        <table className="w-full text-left text-[12.5px]">
          <thead>
            <tr className="bg-line-soft text-[11px] text-ink-faint">
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_to")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_subject")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_via")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_status")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_when")}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={5} className="px-3 py-4 text-center text-ink-faint">Loading…</td></tr>
            )}
            {!isLoading && !rows?.length && (
              <tr><td colSpan={5} className="px-3 py-4 text-center text-ink-faint">{str("notifications.log_none_yet_email")}</td></tr>
            )}
            {rows?.map((r) => (
              <tr key={r.id} className="border-t border-line-soft">
                <td className="px-3 py-2.5 text-ink">{r.to_addr}</td>
                <td className="max-w-[220px] truncate px-3 py-2.5 text-ink-soft" title={r.subject}>{r.subject}</td>
                <td className="px-3 py-2.5 text-ink-faint">{sourceLabel[r.source]}</td>
                <td className="px-3 py-2.5">
                  <StatusBadge status={r.status} />
                  {r.status !== "sent" && r.detail && <div className="mt-0.5 text-[10.5px] text-ink-faint" title={r.detail}>{r.detail}</div>}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-faint">{new Date(r.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
