"use client";
import { useRef, useState } from "react";
import { Check, ChevronDown, Plus, Upload, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBulkEnrolCourseCsv } from "@/lib/hooks/use-courses";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { BulkEnrolColumnField, BulkEnrolResult } from "@/lib/types";
import { useCourseGroups } from "@/lib/hooks/use-courses";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const SEPARATOR_OPTIONS = [
  { value: ",", labelKey: "course.bulk_enrol_separator_comma" },
  { value: ";", labelKey: "course.bulk_enrol_separator_semicolon" },
  { value: "\t", labelKey: "course.bulk_enrol_separator_tab" },
  { value: "|", labelKey: "course.bulk_enrol_separator_pipe" },
];

const ENCODING_OPTIONS = ["utf-8", "utf-8-sig", "iso-8859-1", "windows-1252"];

const FIELD_OPTIONS: { value: BulkEnrolColumnField; labelKey: string }[] = [
  { value: "none", labelKey: "course.bulk_enrol_field_none" },
  { value: "username", labelKey: "course.bulk_enrol_field_username" },
  { value: "email", labelKey: "course.bulk_enrol_field_email" },
  { value: "country", labelKey: "course.bulk_enrol_field_country" },
  { value: "role", labelKey: "course.bulk_enrol_field_role" },
  { value: "group", labelKey: "course.bulk_enrol_field_group" },
];

/**
 * Moodle-style "upload users" bulk course enrolment: a CSV with no
 * header row, where the admin tells us column-by-column what each one
 * means (Username/Email/Country/Role/Group/None) rather than us assuming
 * fixed header names — see course_service.bulk_enrol_from_csv for what
 * happens server-side (matches EXISTING org users only, never creates
 * an account).
 *
 * Mapping comes first in this form, and isn't gated behind picking a
 * file — an admin who already knows their CSV's shape can set Column 1
 * = Username, Column 2 = Role, etc. (addColumn/removeColumn) before
 * ever touching the drop-zone below. Picking a file still runs
 * detectColumns to read its real column count and reconcile it against
 * whatever's already mapped (index-preserving merge), so uploading
 * first with no setup still works exactly as it always has.
 */
export function BulkEnrolCsvModal({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const str = useStr();
  const bulkEnrol = useBulkEnrolCourseCsv(courseId);
  const { data: existingGroups } = useCourseGroups(courseId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [separator, setSeparator] = useState(",");
  const [encoding, setEncoding] = useState("utf-8");
  const [enclosure, setEnclosure] = useState('"');
  // Starts with one column, mappable before any file is even chosen —
  // an admin who already knows their CSV's shape can set up Column 1 =
  // Username, Column 2 = Role, etc. first via addColumn/removeColumn
  // below, then upload a matching file. Picking a file still
  // auto-detects the real column count via detectColumns and reconciles
  // it against whatever's already set (same index-preserving merge as
  // before) — so this also keeps working exactly as before for an admin
  // who just uploads a file first without configuring anything.
  const [columnCount, setColumnCount] = useState(1);
  const [mapping, setMapping] = useState<BulkEnrolColumnField[]>(["none"]);
  const [mappingsOpen, setMappingsOpen] = useState(true);
  const [result, setResult] = useState<BulkEnrolResult | null>(null);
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
    reader.readAsText(f.slice(0, 4096)); // first chunk is plenty to find one full line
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

  const setColumnMapping = (index: number, field: BulkEnrolColumnField) =>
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
  const canSubmit = !!file && hasIdentifierColumn && !bulkEnrol.isPending;

  const submit = () => {
    if (!file) return;
    setError(null);
    bulkEnrol.mutate(
      { file, separator, encoding, enclosure, mapping },
      {
        onSuccess: (r) => setResult(r),
        onError: (e: any) => setError(e?.message || str("course.bulk_enrol_generic_error")),
      }
    );
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{str("course.bulk_enrol_title")}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-6">
          {!result && (
            <p className="mb-4 rounded-lg bg-line-soft/60 p-3 text-[11.5px] leading-relaxed text-ink-soft">
              {str("course.bulk_enrol_intro_hint")}
            </p>
          )}
          {result ? (
            <div className="flex flex-col items-center p-4 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft">
                <Check className="h-5 w-5 text-success" />
              </div>
              <div className="mb-1 font-head text-base text-ink">
                {str("course.bulk_enrol_done_heading", { count: result.enrolled_count })}
              </div>
              {result.promoted_to_teacher_count > 0 && (
                <div className="text-xs text-ink-faint">
                  {str("course.bulk_enrol_done_teachers", { count: result.promoted_to_teacher_count })}
                </div>
              )}
              {result.grouped_count > 0 && (
                <div className="text-xs text-ink-faint">
                  {str("course.bulk_enrol_done_grouped", { count: result.grouped_count })}
                </div>
              )}
              <div className="mt-1 text-[11px] text-ink-faint">{str("course.bulk_enrol_email_sent_hint")}</div>
              {result.enrolled.length > 0 && (
                <div className="mt-4 w-full rounded-lg border border-line bg-line-soft/40 p-3 text-left">
                  <div className="mb-1.5 text-[11.5px] font-medium text-ink-soft">
                    {str("course.bulk_enrol_enrolled_heading", { count: result.enrolled.length })}
                  </div>
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {result.enrolled.map((r) => {
                      const tags = [
                        r.promoted_to_teacher ? str("course.bulk_enrol_teacher_tag") : null,
                        r.group_name ? str("course.bulk_enrol_group_tag", { name: r.group_name }) : null,
                      ].filter(Boolean);
                      return (
                        <div key={r.user_id} className="text-[11px] text-ink-faint">
                          {r.name} &lt;{r.email}&gt;{tags.length > 0 ? ` — ${tags.join(", ")}` : ""}
                        </div>
                      );
                    })}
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
              {result.groups_not_found.length > 0 && (
                <div className="mt-4 w-full rounded-lg border border-line bg-line-soft/40 p-3 text-left">
                  <div className="mb-1.5 text-[11.5px] font-medium text-ink-soft">
                    {str("course.bulk_enrol_groups_not_found_heading", { count: result.groups_not_found.length })}
                  </div>
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {result.groups_not_found.map((g) => (
                      <div key={g.row_number} className="text-[11px] text-ink-faint">
                        {str("course.bulk_enrol_groups_not_found_row", { row: g.row_number, name: g.group_name })}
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
                            onChange={(e) => setColumnMapping(i, e.target.value as BulkEnrolColumnField)}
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
                    {mapping.includes("group") && (
                      <p className="text-[11px] text-ink-faint">
                        {(existingGroups?.length ?? 0) > 0
                          ? str("course.bulk_enrol_group_hint", { names: existingGroups!.map((g) => g.name).join(", ") })
                          : str("course.bulk_enrol_no_groups_hint")}
                      </p>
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
                className={`w-full rounded-lg py-3 text-[13.5px] font-semibold text-white ${!canSubmit ? "bg-line text-ink-faint" : "bg-primary"}`}
              >
                {bulkEnrol.isPending ? str("course.bulk_enrol_uploading") : str("course.bulk_enrol_submit_button")}
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
