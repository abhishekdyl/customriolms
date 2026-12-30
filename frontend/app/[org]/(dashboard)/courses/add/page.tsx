"use client";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { useCreateCourse } from "@/lib/hooks/use-courses";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCourseFields } from "@/lib/hooks/use-course-fields";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
import { ApiError, PLAN_LIMIT_ERROR_CODE } from "@/lib/api-client";
import { localToIso, nowLocal } from "@/lib/utils";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

/** Add Course — its own page now (was the "Create a course" dialog on
 * the old single Courses page). Also collects any org-defined Custom
 * Course Fields inline, same pattern Create User already uses for its
 * own custom profile fields — a required one blocks submit the same
 * way. */
export default function AddCoursePage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const router = useRouter();
  const { data: categories } = useCategories();
  const { data: courseFields } = useCourseFields();
  const createCourse = useCreateCourse();
  const str = useStr();
  const pageTitle = useUIString("nav.courses_add");

  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  // opens_at is mandatory (see useCreateCourse) — pre-filled to right now
  // so the form starts valid rather than forcing an extra click.
  const [opensAt, setOpensAt] = useState(() => nowLocal());
  const [closesAt, setClosesAt] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const minDate = nowLocal();

  const requiredFields = (courseFields ?? []).filter((f) => f.required);
  const missingRequiredField = requiredFields.find((f) => !(customValues[f.shortname] ?? "").trim());
  const dateError = closesAt && closesAt <= opensAt;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !opensAt || dateError || missingRequiredField) return;
    createCourse.mutate(
      {
        title: title.trim(), category_id: categoryId || null,
        opens_at: localToIso(opensAt), closes_at: closesAt ? localToIso(closesAt) : null,
        custom_fields: customValues,
      },
      {
        onSuccess: (course) => router.push(`/${orgSlug}/courses/${course.id}`),
      }
    );
  };

  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />

      <form onSubmit={submit} className="flex max-w-lg flex-col gap-3.5 rounded-xl border border-line bg-surface p-5">
        {createCourse.isError && (
          createCourse.error instanceof ApiError && createCourse.error.code === PLAN_LIMIT_ERROR_CODE ? (
            <PlanLimitDialog message={createCourse.error.message} onClose={() => createCourse.reset()} />
          ) : (
            <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              {createCourse.error instanceof ApiError ? createCourse.error.message : str("admin_courses.create_error")}
            </p>
          )
        )}
        <p className="text-xs text-ink-faint">
          {str("admin_courses.create_description")}
        </p>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={str("admin_courses.course_title_placeholder")} autoFocus required />
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
        >
          <option value="">{str("admin_courses.no_category_option")}</option>
          {categories?.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_courses.opens_label")}</p>
            <input
              type="datetime-local" value={opensAt} min={minDate} required
              onChange={(e) => setOpensAt(e.target.value)}
              className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary"
            />
          </div>
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_courses.closes_label")}</p>
            <input
              type="datetime-local" value={closesAt} min={minDate}
              onChange={(e) => setClosesAt(e.target.value)}
              className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary"
            />
          </div>
        </div>
        {dateError && <p className="text-xs text-danger">{str("admin_courses.close_after_open_error")}</p>}
        <p className="text-[11px] text-ink-faint">
          {str("admin_courses.dates_hint")}
        </p>

        {courseFields && courseFields.length > 0 && (
          <div className="flex flex-col gap-2.5 border-t border-line-soft pt-2.5">
            {courseFields.map((f) => (
              <div key={f.id} className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-ink-faint">
                  {f.name} {f.required && <span className="text-danger">*</span>}
                </label>
                <CustomFieldInput
                  field={f}
                  value={customValues[f.shortname] ?? ""}
                  onChange={(v) => setCustomValues((prev) => ({ ...prev, [f.shortname]: v }))}
                />
              </div>
            ))}
          </div>
        )}

        <Button type="submit" disabled={createCourse.isPending || !opensAt || !!dateError || !!missingRequiredField}>
          {createCourse.isPending ? str("admin_courses.creating") : str("admin_courses.create_and_add_modules")}
        </Button>
      </form>
    </div>
  );
}
