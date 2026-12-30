/** Shared CSV + Excel export for every "All Reports" table (and the
 * pre-existing Analytics course-performance table, which could switch
 * over to this too, though it isn't touched here). Deliberately NOT
 * using the "xlsx" npm package for the Excel side — its registry
 * version carries two known high-severity advisories (prototype
 * pollution + a ReDoS), both in its FILE-PARSING path; we only ever
 * WRITE a file here, never parse one, but pulling in a flagged
 * dependency for that is still unnecessary risk/noise (every `npm
 * audit` run flags it) when Excel already opens a plain SpreadsheetML
 * XML document natively, with zero extra dependencies and zero parsing
 * of anything untrusted. The `?mso-application` processing instruction
 * is what tells Excel "trust this .xls, don't warn about a format
 * mismatch" — the standard, decades-old trick for this exact need. */

export type ExportCell = string | number | null;

function filenameBase(name: string): string {
  return `${name}-${new Date().toISOString().slice(0, 10)}`;
}

export function exportRowsAsCsv(filename: string, headers: string[], rows: ExportCell[][]): void {
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${filenameBase(filename)}.csv`);
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function cellXml(cell: ExportCell): string {
  if (cell === null || cell === undefined || cell === "") return "<Cell/>";
  if (typeof cell === "number" && Number.isFinite(cell)) {
    return `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`;
  }
  return `<Cell><Data ss:Type="String">${xmlEscape(String(cell))}</Data></Cell>`;
}

export function exportRowsAsExcel(filename: string, sheetName: string, headers: string[], rows: ExportCell[][]): void {
  const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`).join("")}</Row>`;
  const bodyRows = rows.map((row) => `<Row>${row.map(cellXml).join("")}</Row>`).join("");
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${xmlEscape(sheetName).slice(0, 31)}">
<Table>
${headerRow}
${bodyRows}
</Table>
</Worksheet>
</Workbook>`;
  downloadBlob(new Blob([xml], { type: "application/vnd.ms-excel" }), `${filenameBase(filename)}.xls`);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
