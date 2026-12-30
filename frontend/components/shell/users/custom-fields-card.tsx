"use client";
import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProfileFields, useCreateProfileField, useDeleteProfileField } from "@/lib/hooks/use-profile-fields";
import { ApiError } from "@/lib/api-client";
import { toastSuccess } from "@/lib/toast";
import type { ProfileField, ProfileFieldType } from "@/lib/types";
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

// Values are registry keys (users_admin.field_type_*), resolved at
// render time via str() — see fieldTypeOptions usages below.
export const fieldTypeOptionKeys: { value: ProfileFieldType; key: string }[] = [
  { value: "input", key: "users_admin.field_type_short_text" },
  { value: "textarea", key: "users_admin.field_type_long_text" },
  { value: "checkbox", key: "users_admin.field_type_checkbox" },
  { value: "radio", key: "users_admin.field_type_radio" },
  { value: "select", key: "users_admin.field_type_select" },
  { value: "datetime", key: "users_admin.field_type_datetime" },
];

/** Custom Profile Fields — its own page now (was a small card tucked
 * into the old single Users & Access page). Org-wide field catalog
 * asked of every new user, same audience as the rest of User
 * Management. */
export function CustomFieldsCard({ canManage }: { canManage: boolean }) {
  const { data: fields = [], isLoading } = useProfileFields();
  const create = useCreateProfileField();
  const del = useDeleteProfileField();
  const [adding, setAdding] = useState(false);
  const [shortname, setShortname] = useState("");
  const [name, setName] = useState("");
  const [fieldType, setFieldType] = useState<ProfileFieldType>("input");
  const [options, setOptions] = useState("");
  const [required, setRequired] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const str = useStr();

  const needsOptions = fieldType === "radio" || fieldType === "select";

  const reset = () => {
    setAdding(false); setShortname(""); setName(""); setFieldType("input");
    setOptions(""); setRequired(false); setLocalError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShortname = shortname.trim().toLowerCase().replace(/\s+/g, "_");
    if (!cleanShortname || !name.trim()) {
      setLocalError(str("users_admin.shortname_label_required_error"));
      return;
    }
    const optionList = options.split(",").map((o) => o.trim()).filter(Boolean);
    if (needsOptions && optionList.length === 0) {
      setLocalError(str("users_admin.options_required_error"));
      return;
    }
    setLocalError(null);
    create.mutate(
      { shortname: cleanShortname, name: name.trim(), field_type: fieldType, options: optionList, required },
      {
        onSuccess: () => { reset(); toastSuccess(str("users_admin.field_added_toast")); },
        onError: (err) => setLocalError(err instanceof ApiError ? err.message : str("users_admin.field_create_error")),
      }
    );
  };

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink">{str("users_admin.custom_fields_title")}</span>
        {canManage && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-[12.5px] font-medium text-primary">
            <Plus size={14} /> {str("users_admin.add_field")}
          </button>
        )}
      </div>
      <p className="mb-3 text-[11px] text-ink-faint">
        {str("users_admin.custom_fields_desc")}
      </p>

      {isLoading ? (
        <p className="text-[12.5px] text-ink-faint">{str("users_admin.loading")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {fields.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5">
              <div>
                <div className="text-[13px] text-ink">
                  {f.name} {f.required && <span className="text-danger">*</span>}
                </div>
                <div className="text-[11px] text-ink-faint">
                  {str(fieldTypeOptionKeys.find((o) => o.value === f.field_type)?.key ?? "")} · {f.shortname}
                  {f.options.length > 0 && ` · ${f.options.join(", ")}`}
                </div>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => del.mutate(f.id)}
                  disabled={del.isPending}
                  className="flex-shrink-0 rounded-md p-1.5 text-ink-faint hover:bg-danger-soft hover:text-danger"
                  aria-label={`Delete ${f.name}`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          {fields.length === 0 && !adding && <p className="text-[12.5px] text-ink-faint">{str("users_admin.no_custom_fields")}</p>}
        </div>
      )}

      {adding && (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3 rounded-md border border-line-soft bg-bg-soft p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-ink">{str("users_admin.new_field")}</span>
            <button type="button" onClick={reset} className="text-ink-faint"><X size={14} /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.label")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={str("users_admin.label_placeholder")} maxLength={200} />
            </div>
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.shortname_label")}</Label>
              <Input value={shortname} onChange={(e) => setShortname(e.target.value)} placeholder={str("users_admin.shortname_placeholder")} maxLength={100} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.field_type_label")}</Label>
              <select
                value={fieldType}
                onChange={(e) => setFieldType(e.target.value as ProfileFieldType)}
                className="h-10 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] outline-none focus-visible:border-primary"
              >
                {fieldTypeOptionKeys.map((o) => <option key={o.value} value={o.value}>{str(o.key)}</option>)}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
                {str("users_admin.required")}
              </label>
            </div>
          </div>
          {needsOptions && (
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("users_admin.options_label")}</Label>
              <Input value={options} onChange={(e) => setOptions(e.target.value)} placeholder={str("users_admin.options_placeholder")} />
            </div>
          )}
          {localError && <p className="text-[12px] text-danger">{localError}</p>}
          <div className="flex items-center gap-2">
            {/* "Add field" IS this form's save button — there's no separate
             * draft state to commit, each field is created the moment
             * it's submitted. */}
            <Button type="submit" disabled={create.isPending}>{create.isPending ? str("users_admin.adding") : str("users_admin.add_field")}</Button>
            <button type="button" onClick={reset} className="text-[12.5px] text-ink-faint">{str("users_admin.cancel")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
