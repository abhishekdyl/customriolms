/** Shared CSV export for every "All Reports" table (and the pre-existing
 * Analytics course-performance table, which could switch over to this
 * too, though it isn't touched here). Excel export was dropped per the
 * user's own simplification — CSV only, via a single "Export report"
 * button (see export-buttons.tsx). */

export type ExportCell = string | number | null;

function filenameBase(name: string): string {
  return `${name}-${new Date().toISOString().slice(0, 10)}`;
}

export function exportRowsAsCsv(filename: string, headers: string[], rows: ExportCell[][]): void {
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenameBase(filename)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
