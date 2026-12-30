"use client";
import { Download } from "lucide-react";
import { exportRowsAsCsv, type ExportCell } from "@/lib/report-export";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/** The single CSV export button every "All Reports" table (and the
 * Analytics page's own course-performance table) gets — pass it the
 * already-flattened table (same headers/rows you're rendering) and a
 * filename stem. Excel export was dropped per the user's own
 * simplification — just CSV, labeled "Export report" everywhere. */
export function ExportButtons({ filename, headers, rows }: { filename: string; headers: string[]; rows: ExportCell[][] }) {
  const label = useUIString("all_reports.export_button");
  return (
    <button
      type="button" onClick={() => exportRowsAsCsv(filename, headers, rows)}
      className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-ink-soft"
    >
      <Download className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
