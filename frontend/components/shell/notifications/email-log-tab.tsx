"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, Mail, MinusCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEmailLog, useBulkDeleteEmailLog, fetchEmailLogForExport } from "@/lib/hooks/use-notifications";
import { ConfirmRow } from "@/components/shell/recognition/ui";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { friendlyError, toastErrorMessage } from "@/lib/toast";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const PAGE_SIZES = [10, 50, 100, 500] as const;

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function StatusBadge({ status }: { status: "sent" | "failed" | "skipped" }) {
  const str = useStr();
  if (status === "sent") {
    return (
      <span className="flex w-fit items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-success">
        <CheckCircle2 size={11} /> {str("notifications.log_status_sent")}
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="flex w-fit items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-danger">
        <AlertCircle size={11} /> {str("notifications.log_status_failed")}
      </span>
    );
  }
  return (
    <span className="flex w-fit items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-faint">
      <MinusCircle size={11} /> {str("notifications.log_status_not_sent")}
    </span>
  );
}

/** "Kis ko kab kaunsa mail gaya" — every password-reset, reminder, invite
 * and SMTP test send this org has triggered, newest first. Same
 * pagination/search/date-filter/export/bulk-delete layout as Audit Log. */
export function EmailLogTab() {
  const str = useStr();

  const statuses = [
    { value: "", label: str("notifications.log_status_all") },
    { value: "sent", label: str("notifications.log_status_sent") },
    { value: "failed", label: str("notifications.log_status_failed") },
    { value: "skipped", label: str("notifications.log_status_not_sent") },
  ];

  const [searchDraft, setSearchDraft] = useState("");
  const [dateFromDraft, setDateFromDraft] = useState("");
  const [dateToDraft, setDateToDraft] = useState("");
  const [applied, setApplied] = useState({ search: "", date_from: "", date_to: "" });
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  const filters = {
    status: status || undefined,
    search: applied.search || undefined,
    date_from: applied.date_from ? `${applied.date_from}T00:00:00` : undefined,
    date_to: applied.date_to ? `${applied.date_to}T23:59:59` : undefined,
    page,
    page_size: pageSize,
  };
  const { data, isLoading, isFetching } = useEmailLog(filters);
  const bulkDelete = useBulkDeleteEmailLog();

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rangeFrom = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeTo = Math.min(page * pageSize, total);

  const applyFilters = () => {
    setApplied({ search: searchDraft.trim(), date_from: dateFromDraft, date_to: dateToDraft });
    setPage(1);
    setSelected(new Set());
  };

  const changeStatus = (v: string) => {
    setStatus(v);
    setPage(1);
    setSelected(new Set());
  };

  const changePageSize = (v: number) => {
    setPageSize(v);
    setPage(1);
    setSelected(new Set());
  };

  const goToPage = (p: number) => {
    setPage(Math.min(Math.max(1, p), totalPages));
    setSelected(new Set());
  };

  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleSelectAll = () => {
    setSelected(allOnPageSelected ? new Set() : new Set(rows.map((r) => r.id)));
  };
  const toggleRow = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const runBulkDelete = () => {
    bulkDelete.mutate([...selected], {
      onSuccess: () => {
        setSelected(new Set());
        setConfirmingDelete(false);
      },
    });
  };

  const exportExcel = async () => {
    setIsExporting(true);
    setExportError(false);
    try {
      const exportRows = await fetchEmailLogForExport({
        status: filters.status, search: filters.search, date_from: filters.date_from, date_to: filters.date_to,
      });
      const header = [
        str("notifications.log_col_when"), str("notifications.log_col_to"), str("notifications.log_col_email"), str("notifications.log_col_status"),
      ];
      const lines = [header, ...exportRows.map((r) => [
        new Date(r.created_at).toLocaleString(),
        [r.to_name, r.to_addr].filter(Boolean).join(" — "),
        [r.kind, r.subject].filter(Boolean).join(" — "),
        r.status,
      ])].map((line) => line.map((cell) => csvCell(String(cell))).join(","));
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `email-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(true);
      toastErrorMessage(str("notifications.log_export_error"));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <p className="max-w-[640px] text-[11.5px] text-ink-faint">
          {str("notifications.log_desc_email")}
          {data && ` — ${str("notifications.log_summary", { sent: data.sent_count, failed: data.failed_count, skipped: data.skipped_count })}`}
        </p>
        <Button type="button" onClick={exportExcel} disabled={isExporting} className="shrink-0">
          <Download className="h-3.5 w-3.5" /> {isExporting ? str("audit_log.exporting") : str("audit_log.export_button")}
        </Button>
      </div>
      {exportError && <p className="mb-3 text-xs text-danger">{str("notifications.log_export_error")}</p>}

      <div className="mb-4 grid gap-3 rounded-[10px] border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-ink-faint">{str("audit_log.search_label")}</label>
          <Input
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") applyFilters(); }}
            placeholder={str("notifications.log_search_placeholder")}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-ink-faint">{str("notifications.log_status_label")}</label>
          <select
            value={status}
            onChange={(e) => changeStatus(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-ink-faint">{str("audit_log.from_label")}</label>
          <Input type="date" value={dateFromDraft} onChange={(e) => setDateFromDraft(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-ink-faint">{str("audit_log.to_label")}</label>
          <Input type="date" value={dateToDraft} onChange={(e) => setDateToDraft(e.target.value)} />
        </div>
        <div className="flex items-end">
          <Button type="button" variant="secondary" onClick={applyFilters} className="w-full">
            {str("audit_log.search_button")}
          </Button>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {selected.size > 0 && !confirmingDelete && (
            <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmingDelete(true)}>
              <Trash2 className="h-3.5 w-3.5" /> {str("audit_log.delete_selected", { count: selected.size })}
            </Button>
          )}
          {confirmingDelete && (
            <div className="flex items-center gap-2 rounded-md bg-danger-soft px-3 py-1.5">
              <span className="text-xs text-ink">{str("audit_log.delete_confirm", { count: selected.size })}</span>
              <Button size="sm" variant="destructive" disabled={bulkDelete.isPending} onClick={runBulkDelete}>
                {bulkDelete.isPending ? str("audit_log.deleting") : str("audit_log.delete_selected", { count: selected.size })}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(false)}>{str("audit_log.cancel")}</Button>
            </div>
          )}
          {bulkDelete.isError && <p className="text-xs text-danger">{friendlyError(bulkDelete.error, str("notifications.log_delete_error"))}</p>}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-ink-faint">{str("audit_log.page_size_label")}</label>
          <select
            value={pageSize}
            onChange={(e) => changePageSize(Number(e.target.value))}
            className="h-8 rounded-md border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
          >
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-[10px] border border-line">
        <table className="w-full text-left text-[12.5px]">
          <thead>
            <tr className="bg-line-soft text-[11px] text-ink-faint">
              <th className="w-9 px-3 py-2">
                <input type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAll} className="h-3.5 w-3.5 rounded border-line" />
              </th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_when")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_to")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_email")}</th>
              <th className="px-3 py-2 font-medium">{str("notifications.log_col_status")}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={5} className="px-3 py-4 text-center text-ink-faint">{str("audit_log.loading")}</td></tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-ink-faint">
                  <Mail className="mx-auto mb-1.5 h-4 w-4" />
                  {total === 0 && !applied.search && !applied.date_from && !applied.date_to && !status
                    ? str("notifications.log_none_yet_email")
                    : str("audit_log.no_match")}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className={`border-t border-line-soft align-top transition-colors ${selected.has(r.id) ? "bg-primary-soft/40" : ""}`}>
                <td className="px-3 py-2.5">
                  <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleRow(r.id)} className="h-3.5 w-3.5 rounded border-line" />
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-faint">{new Date(r.created_at).toLocaleString()}</td>
                <td className="px-3 py-2.5">
                  {r.to_name && <div className="font-medium text-ink">{r.to_name}</div>}
                  <div className={r.to_name ? "text-ink-faint" : "text-ink"}>{r.to_addr}</div>
                </td>
                <td className="max-w-[260px] px-3 py-2.5">
                  {r.kind && <div className="font-medium text-ink">{r.kind}</div>}
                  <div className="truncate text-ink-faint" title={r.subject}>{r.subject}</div>
                </td>
                <td className="px-3 py-2.5">
                  <StatusBadge status={r.status} />
                  {r.status !== "sent" && r.detail && <div className="mt-0.5 text-[10.5px] text-ink-faint" title={r.detail}>{r.detail}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[11px] text-ink-faint">
          {str("audit_log.pagination_summary", { from: rangeFrom, to: rangeTo, total })}
        </p>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" disabled={page <= 1 || isFetching} onClick={() => goToPage(page - 1)}>
            <ChevronLeft className="h-3.5 w-3.5" /> {str("audit_log.prev_page")}
          </Button>
          <span className="px-2 text-[11px] text-ink-faint">{str("audit_log.page_label", { page, pages: totalPages })}</span>
          <Button type="button" variant="ghost" size="sm" disabled={page >= totalPages || isFetching} onClick={() => goToPage(page + 1)}>
            {str("audit_log.next_page")} <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
