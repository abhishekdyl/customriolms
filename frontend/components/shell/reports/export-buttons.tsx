"use client";
import { Download } from "lucide-react";
import { exportRowsAsCsv, exportRowsAsExcel, type ExportCell } from "@/lib/report-export";

/** The CSV + Excel export buttons every "All Reports" table gets —
 * pass it the already-flattened table (same headers/rows you're
 * rendering) and a filename stem; it builds both files client-side. */
export function ExportButtons({
  filename, sheetName, headers, rows,
}: { filename: string; sheetName: string; headers: string[]; rows: ExportCell[][] }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button" onClick={() => exportRowsAsCsv(filename, headers, rows)}
        className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-ink-soft"
      >
        <Download className="h-3.5 w-3.5" /> CSV
      </button>
      <button
        type="button" onClick={() => exportRowsAsExcel(filename, sheetName, headers, rows)}
        className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-ink-soft"
      >
        <Download className="h-3.5 w-3.5" /> Excel
      </button>
    </div>
  );
}
