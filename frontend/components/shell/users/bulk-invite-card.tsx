"use client";
import { useRef, useState } from "react";
import { Upload, Loader2 } from "lucide-react";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useUsers, useBulkInvite } from "@/lib/hooks/use-users";
import { useProfileFields } from "@/lib/hooks/use-profile-fields";
import { ApiError } from "@/lib/api-client";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
import type { BulkInviteResult, ProfileField } from "@/lib/types";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

// A sensible example value per field type, so a downloaded template row
// is something an admin can just overwrite rather than puzzle out. A
// required field gets a value that visibly flags itself as a stand-in
// ("Required - replace", "REQUIRED_TRUE") rather than something that
// looks like real data (an admin who re-uploads the template unedited
// as a test should still get real example users, but notice instantly
// which cells were the ones they had to fill in for real).
function exampleValueFor(field: ProfileField): string {
  const tag = field.required ? "REQUIRED" : "optional";
  switch (field.field_type) {
    case "checkbox":
      return field.required ? "true" : "false";
    case "radio":
    case "select":
      return field.options[0] ?? tag;
    case "textarea":
      return field.required ? "Required - replace with real notes" : "Optional notes";
    case "datetime":
      return "2026-01-15T09:00";
    default:
      return field.required ? "Required - replace with real value" : "Optional";
  }
}

// Only name/email are mandatory (see invite_service.bulk_invite_from_csv's
// row check); team_name/role/phone/location/city/country are all
// optional. One column per custom field the org has actually defined
// (keyed by shortname) is appended after those eight fixed columns, so
// the template an admin downloads always matches what bulk-invite
// expects right now, mandatory fields included. Takes the live field
// list directly rather than trusting a value already in React state, so
// a template built the instant after a field was added/removed is never
// stale. The asterisk convention used in the UI hint below is
// deliberately NOT baked into these header names — the backend matches
// columns by exact name ("name", not "name*"), so a literal asterisk in
// the header would break a re-upload of this exact file.
function buildCsvTemplate(customFields: ProfileField[]): string {
  const headers = ["name", "email", "team_name", "role", "phone", "location", "city", "country", ...customFields.map((f) => f.shortname)];
  const exampleRow = ["Jane Doe", "jane.doe@example.com", "Assembly Line Ops", "learner", "+919876543210", "HQ", "Bengaluru", "India", ...customFields.map(exampleValueFor)];
  return `${headers.join(",")}\n${exampleRow.join(",")}\n`;
}

function downloadCsvTemplate(customFields: ProfileField[]) {
  const blob = new Blob([buildCsvTemplate(customFields)], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bulk-invite-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/** Bulk Invite Learners — its own page now (was the CSV drop-zone tile
 * on the old single Users & Access page, alongside the single-user
 * form and QR codes which moved to their own "Create User" page). */
export function BulkInviteCard() {
  const { data: org } = useMyOrg();
  const { data: users } = useUsers();
  const { data: profileFields, isLoading: fieldsLoading, refetch: refetchProfileFields } = useProfileFields();
  const requiredFields = (profileFields ?? []).filter((f) => f.required);
  const bulkInvite = useBulkInvite();
  const str = useStr();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bulkResult, setBulkResult] = useState<BulkInviteResult | null>(null);
  const [seatLimitMessage, setSeatLimitMessage] = useState<string | null>(null);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);

  const activeCount = users?.filter((u) => u.status !== "suspended" && u.status !== "deactivated").length ?? 0;
  const seatLimit = org?.user_limit ?? 0;
  const atLimit = seatLimit > 0 && activeCount >= seatLimit;
  const domainRestricted = (org?.allowed_domains?.length ?? 0) > 0;

  const runBulkInvite = (file: File) => {
    setBulkResult(null);
    bulkInvite.mutate(file, {
      onSuccess: (result) => {
        setBulkResult(result);
        if (result.seat_limited.length > 0) {
          setSeatLimitMessage(
            `${result.seat_limited.length} row${result.seat_limited.length === 1 ? "" : "s"} couldn't be invited — your org is at its ${seatLimit}-seat limit.`,
          );
        }
      },
    });
  };

  const onCsvSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    runBulkInvite(file);
    e.target.value = "";
  };

  const handleCsvDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingCsv(false);
    if (atLimit) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      alert(str("users_admin.csv_drop_error"));
      return;
    }
    runBulkInvite(file);
  };

  return (
    <div className="max-w-xl">
      {seatLimitMessage && <PlanLimitDialog message={seatLimitMessage} onClose={() => setSeatLimitMessage(null)} />}
      <div
        onDragOver={(e) => { e.preventDefault(); if (!atLimit && !bulkInvite.isPending) setIsDraggingCsv(true); }}
        onDragLeave={() => setIsDraggingCsv(false)}
        onDrop={bulkInvite.isPending ? undefined : handleCsvDrop}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
          isDraggingCsv ? "border-primary bg-primary-soft" : "border-line bg-surface"
        }`}
      >
        {bulkInvite.isPending ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <div className="mt-2.5 text-[13px] font-medium text-ink">{str("users_admin.bulk_csv_uploading_title")}</div>
            <div className="mt-1 text-xs text-ink-faint">{str("users_admin.bulk_csv_uploading_hint")}</div>
          </>
        ) : (
          <>
            <Upload className="h-5 w-5 text-ink-faint" />
            <div className="mt-2.5 text-[13px] text-ink">{str("users_admin.bulk_csv_drop")}</div>
            <div className="mt-1 text-xs text-ink-faint">
              {str("users_admin.bulk_csv_auto_assign")}
              {domainRestricted ? str("users_admin.bulk_csv_rows_skipped_suffix", { domains: org!.allowed_domains.map((d) => "@" + d).join("/") }) : ""}
            </div>
            <div className="mt-1 text-[11px] text-ink-faint">
              {str("users_admin.bulk_csv_required_cols")}
            </div>
            {requiredFields.length > 0 && (
              <div className="mt-1 text-[11px] text-ink-faint">
                {str("users_admin.bulk_csv_must_include", { fields: requiredFields.map((f) => f.shortname).join(", ") })}
              </div>
            )}
            {atLimit ? (
              <div className="mt-2.5 text-[11.5px] text-danger">{str("users_admin.bulk_csv_blocked")}</div>
            ) : (
              <>
                <button onClick={() => fileInputRef.current?.click()} className="mt-2.5 text-xs font-medium text-primary">
                  {str("users_admin.choose_csv")}
                </button>
                <button
                  onClick={async () => {
                    // Org fields can be added/removed at any time, so pull
                    // the latest list right before building the file
                    // instead of trusting whatever happened to be cached.
                    const fresh = await refetchProfileFields();
                    downloadCsvTemplate(fresh.data ?? profileFields ?? []);
                  }}
                  disabled={fieldsLoading}
                  className="mt-1 text-[11px] text-ink-faint underline disabled:opacity-50"
                >
                  {str("users_admin.download_template")}
                </button>
                <input ref={fileInputRef} type="file" accept=".csv" onChange={onCsvSelected} className="hidden" />
              </>
            )}
          </>
        )}
        {bulkResult && (
          <div className="mt-3 w-full rounded-lg bg-paper p-2.5 text-left text-[11px] text-ink-soft">
            <div className="font-medium text-success">{str("users_admin.invited_count", { count: bulkResult.invited })}</div>
            {bulkResult.invited > 0 && (
              <div className="mt-0.5">
                {str("users_admin.temp_password_notice")}
              </div>
            )}
            {bulkResult.skipped.length > 0 && <div>{str("users_admin.already_registered", { count: bulkResult.skipped.length })}</div>}
            {bulkResult.domain_rejected.length > 0 && <div>{str("users_admin.outside_allowed_domain", { count: bulkResult.domain_rejected.length })}</div>}
            {bulkResult.seat_limited.length > 0 && <div>{str("users_admin.skipped_no_seats", { count: bulkResult.seat_limited.length })}</div>}
          </div>
        )}
        {bulkInvite.isError && (
          <div className="mt-2 text-[11px] text-danger">
            {bulkInvite.error instanceof ApiError ? bulkInvite.error.message : str("users_admin.csv_upload_failed")}
          </div>
        )}
      </div>
    </div>
  );
}
