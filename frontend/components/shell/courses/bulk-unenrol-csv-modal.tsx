"use client";
import { useRef, useState } from "react";
import { Check, ChevronDown, Plus, Upload, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBulkUnenrolCourseCsv } from "@/lib/hooks/use-courses";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { BulkUnenrolColumnField, BulkUnenrolResult } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

// Same CSV-separator/encoding choices as the Bulk enrol modal — these are
// generic, not enrol-specific, so the same UI-string keys are reused here
// rather than duplicated.
const SEPARATOR_OPTIONS = [
  { value: ",", labelKey: "course.bulk_enrol_separator_comma" },
  { value: ";", labelKey: "course.bulk_enrol_separator_semicolon" },
  { value: "\t", labelKey: "course.bulk_enrol_separator_tab" },
  { value: "|", labelKey: "course.bulk_enrol_separator_pipe" },
];

const ENCODING_OPTIONS = ["utf-8", "utf-8-sig", "iso-8859-1", "windows-1252"];

// No "role"/"group" options here — nothing's being set on the way out,
// only matched-and-removed — see course_service.bulk_unenrol_from_csv.
const FIELD_OPTIONS: { value: BulkUnenrolColumnField; labelKey: string }[] = [
  { value: "none", labelKey: "course.bulk_enrol_field_none" },
  { value: "username", labelKey: "course.bulk_enrol_field_username" },
  { value: "email", labelKey: "course.bulk_enrol_field_email" },
  { value: "country", labelKey: "course.bulk_enrol_field_country" },
];

/**
 * The reverse of BulkEnrolCsvModal, same CSV-shape/mapping-first workflow
 * (no header row, column-by-column mapping configurable before a file is
 * even chosen, addColumn/removeColumn, detectColumns reconciling the real
 * column count against whatever's already mapped on file-pick) — but this
 * one matches a row to an EXISTING user and REMOVES their direct
 * enrolment from this course instead of adding it; see
 * course_service.bulk_unenrol_from_csv for exactly what's skipped (a
 * participant only via team/admin/teacher) and what's cleaned up
 * (group membership, due-date override) for a removed row.
 */
export function BulkUnenrolCsvModal({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const str = useStr();
  const bulkUnenrol = useBulkUnenrolCourseCsv(courseId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [separator, setSeparator] = useState(",");
  const [encoding, setEncoding] = useState("utf-8");
  const [enclosure, setEnclosure] = useState('"');
  const [columnCount, setColumnCount] = useState(1);
  const [mapping, setMapping] = useState<BulkUnenrolColumnField[]>(["none"]);
  const [mappingsOpen, setMappingsOpen] = useState(true);
  const [result, setResult] = useState<BulkUnenrolResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const detectColumns = (f: File, sep: string) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const firstLine = text.split(/\r\n|\r|\n/).find((l) => l.trim().length > 0) ?? "";
      const cols = firstLine.split(sep === "\t" ? "\t" : sep).length || 1;
      setColumnCount(cols);
      setMapping((prev) => {
        const next = Array.from({ length: cols }, (_, i) => prev[i] ?? "none");
        return next;
      });
    };
    reader.readAsText(f.slice(0, 4096));
  };

  const pickFile = (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    detectColumns(f, separator);
  };

  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) pickFile(f);
    e.target.value = "";
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".csv")) {
      setError(str("course.bulk_enrol_not_csv_error"));
      return;
    }
    pickFile(f);
  };

  const onSeparatorChange = (next: string) => {
    setSeparator(next);
    if (file) detectColumns(file, next);
  };

  const setColumnMapping = (index: number, field: BulkUnenrolColumnField) =>
    setMapping((prev) => prev.map((m, i) => (i === index ? field : m)));

  const addColumn = () => {
    setColumnCount((c) => c + 1);
    setMapping((prev) => [...prev, "none"]);
  };
  const removeColumn = (index: number) => {
    setColumnCount((c) => Math.max(1, c - 1));
    setMapping((prev) => prev.filter((_, i) => i !== index));
  };

  const hasIdentifierColumn = mapping.includes("username") || mapping.includes("email");
  const canSubmit = !!file && hasIdentifierColumn && !bulkUnenrol.isPending;

  const submit = () => {
    if (!file) return;
    setError(null);
    bulkUnenrol.mutate(
      { file, separator, encoding, enclosure, mapping },
      {
        onSuccess: (r) => setResult(r),
        onError: (e: any) => setError(e?.message || str("course.bulk_unenrol_generic_error")),
      }
    );
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{str("course.bulk_unenrol_title")}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-6">
          {!result && (
            <p className="mb-4 rounded-lg bg-line-soft/60 p-3 text-[11.5px] leading-relaxed text-ink-soft">
              {str("course.bulk_unenrol_intro_hint")}
            </p>
          )}
          {result ? (
            <div className="flex flex-col items-center p-4 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft">
                <Check className="h-5 w-5 text-success" />
              </div>
              <div className="mb-1 font-head text-base text-ink">
                {str("course.bulk_unenrol_done_heading", { count: result.removed_count })}
              </div>
              <div className="mt-1 text-[11px] text-ink-faint">{str("course.bulk_enrol_email_sent_hint")}</div>
              {result.removed.length > 0 && (
                <div className="mt-4 w-full rounded-lg border border-line bg-line-soft/40 p-3 text-left">
                  <div className="mb-1.5 text-[11.5px] font-medium text-ink-soft">
                    {str("course.bulk_unenrol_removed_heading", { count: result.removed.length })}
                  </div>
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {result.removed.map((r) => (
                      <div key={r.user_id} className="text-[11px] text-ink-faint">
                        {r.name} &lt;{r.email}&gt;
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {result.skipped.length > 0 && (
                <div className="mt-4 w-full rounded-lg border border-line bg-line-soft/40 p-3 text-left">
                  <div className="mb-1.5 text-[11.5px] font-medium text-ink-soft">
                    {str("course.bulk_enrol_skipped_heading", { count: result.skipped.length })}
                  </div>
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {result.skipped.map((s) => (
                      <div key={s.row_number} className="text-[11px] text-ink-faint">
                        {str("course.bulk_enrol_skipped_row", { row: s.row_number })}: {s.reason}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <Button size="sm" className="mt-5" onClick={onClose}>
                {str("course.bulk_enrol_close_button")}
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-4 overflow-hidden rounded-lg border border-line">
                <button
                  onClick={() => setMappingsOpen((v) => !v)}
                  className="flex w-full items-center justify-between bg-line-soft px-3 py-2.5 text-[12.5px] font-semibold text-ink"
                >
                  {str("course.bulk_enrol_mappings_heading")}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mappingsOpen ? "rotate-180" : ""}`} />
                </button>
                {mappingsOpen && (
                  <div className="flex flex-col gap-3 p-3">
                    <p className="text-[11px] text-ink-faint">{str("course.bulk_enrol_mappings_hint")}</p>
                    {mapping.map((field, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <Label className="text-[11.5px] text-ink-soft">
                          {str("course.bulk_enrol_column_label", { n: i + 1 })}
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={field}
                            onChange={(e) => setColumnMapping(i, e.target.value as BulkUnenrolColumnField)}
                            className="w-44 rounded-md border border-line px-2.5 py-1.5 text-sm"
                          >
                            {FIELD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{str(o.labelKey)}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={() => removeColumn(i)}
                            disabled={columnCount <= 1}
                            className="rounded-md p-1 text-ink-faint hover:text-danger disabled:pointer-events-none disabled:opacity-30"
                            title={str("course.bulk_enrol_remove_column_tooltip")}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addColumn}
                      className="flex items-center gap-1 self-start text-[12px] font-medium text-primary"
                    >
                      <Plus className="h-3.5 w-3.5" /> {str("course.bulk_enrol_add_column_button")}
                    </button>
                    {!hasIdentifierColumn && (
                      <p className="text-[11px] text-danger">{str("course.bulk_enrol_need_identifier_hint")}</p>
                    )}
                  </div>
                )}
              </div>

              <Label className="mb-1 block text-[11.5px] text-ink-soft">
                {str("course.bulk_enrol_file_label")} <span className="text-danger">*</span>
              </Label>
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={onDrop}
                className={`mb-4 flex flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
                  isDragging ? "border-primary bg-primary-soft" : "border-line bg-surface"
                }`}
              >
                <Upload className="h-5 w-5 text-ink-faint" />
                <div className="mt-2.5 text-[13px] text-ink">
                  {file ? file.name : str("course.bulk_enrol_drop_hint")}
                </div>
                <button onClick={() => fileInputRef.current?.click()} className="mt-2.5 text-xs font-medium text-primary">
                  {str("course.bulk_enrol_choose_file")}
                </button>
                <input ref={fileInputRef} type="file" accept=".csv" onChange={onFileSelected} className="hidden" />
              </div>

              <div className="mb-4 grid grid-cols-2 gap-3">
                <div>
                  <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("course.bulk_enrol_separator_label")}</Label>
                  <select
                    value={separator}
                    onChange={(e) => onSeparatorChange(e.target.value)}
                    className="w-full rounded-md border border-line px-2.5 py-2 text-sm"
                  >
                    {SEPARATOR_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{str(o.labelKey)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("course.bulk_enrol_encoding_label")}</Label>
                  <select
                    value={encoding}
                    onChange={(e) => setEncoding(e.target.value)}
                    className="w-full rounded-md border border-line px-2.5 py-2 text-sm"
                  >
                    {ENCODING_OPTIONS.map((o) => <option key={o} value={o}>{o.toUpperCase()}</option>)}
                  </select>
                </div>
              </div>

              <div className="mb-4">
                <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("course.bulk_enrol_enclosure_label")}</Label>
                <Input value={enclosure} onChange={(e) => setEnclosure(e.target.value)} maxLength={1} className="w-20" />
              </div>

              {error && <p className="mb-3 text-[11.5px] text-danger">{error}</p>}

              <button
                onClick={submit}
                disabled={!canSubmit}
                className={`w-full rounded-lg py-3 text-[13.5px] font-semibold text-white ${!canSubmit ? "bg-line text-ink-faint" : "bg-danger"}`}
              >
                {bulkUnenrol.isPending ? str("course.bulk_unenrol_uploading") : str("course.bulk_unenrol_submit_button")}
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
