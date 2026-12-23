"use client";
import { useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Plus, Trash2, Tag, X, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCourses, useCreateCourse, useDeleteCourse, useImportCourse } from "@/lib/hooks/use-courses";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { CategoryManager } from "@/components/shell/courses/category-manager";
import { AssignModal } from "@/components/shell/courses/assign-modal";
import { CourseCard } from "@/components/shell/courses/course-card";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
import { hasCapability } from "@/lib/capabilities";
import { ApiError, PLAN_LIMIT_ERROR_CODE } from "@/lib/api-client";
import { localToIso, nowLocal } from "@/lib/utils";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { CourseExportFile } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

function ImportCourseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const { org } = useParams<{ org: string }>();
  const importCourse = useImportCourse();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<CourseExportFile | null>(null);
  const str = useStr();

  const reset = () => { setParseError(null); setFileName(null); setParsed(null); importCourse.reset(); };

  const pickFile = async (file: File) => {
    setParseError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (json?.format !== "riosmart-course-export-v1") {
        setParseError(str("admin_courses.not_export_file_error"));
        setParsed(null);
        return;
      }
      setParsed(json);
    } catch {
      setParseError(str("admin_courses.cant_read_file_error"));
      setParsed(null);
    }
  };

  const confirmImport = () => {
    if (!parsed) return;
    importCourse.mutate({ file: parsed });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{str("admin_courses.import_course_title")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3.5 p-6">
          {importCourse.isSuccess ? (
            <>
              <p className="rounded-lg bg-success-soft px-3 py-2 text-xs text-success">
                {str("admin_courses.import_success", { title: importCourse.data.course.title })}
              </p>
              {importCourse.data.warnings.length > 0 && (
                <div className="rounded-lg bg-amber-soft px-3 py-2 text-xs text-amber">
                  <p className="mb-1 font-medium">{str("admin_courses.needs_attention")}</p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {importCourse.data.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}
              <div className="flex gap-2">
                <Button onClick={() => router.push(`/${org}/courses/${importCourse.data.course.id}`)}>{str("admin_courses.open_course")}</Button>
                <Button variant="secondary" onClick={() => { reset(); onOpenChange(false); }}>{str("admin_courses.close")}</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-ink-faint">
                {str("admin_courses.import_description")}
              </p>
              <input
                ref={fileInputRef} type="file" accept="application/json,.json" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); }}
              />
              <button
                type="button" onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-xs text-ink-soft hover:border-primary"
              >
                <Upload className="h-4 w-4" /> {fileName ?? str("admin_courses.choose_file")}
              </button>
              {parseError && <p className="text-xs text-danger">{parseError}</p>}
              {importCourse.isError && (
                importCourse.error instanceof ApiError && importCourse.error.code === PLAN_LIMIT_ERROR_CODE ? (
                  <PlanLimitDialog message={importCourse.error.message} onClose={() => importCourse.reset()} />
                ) : (
                  <p className="text-xs text-danger">
                    {importCourse.error instanceof ApiError ? importCourse.error.message : str("admin_courses.import_generic_error")}
                  </p>
                )
              )}
              <Button onClick={confirmImport} disabled={!parsed || importCourse.isPending}>
                {importCourse.isPending ? str("admin_courses.importing") : str("admin_courses.import_button")}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CreateCourseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { data: categories } = useCategories();
  const createCourse = useCreateCourse();
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  // opens_at is mandatory (see useCreateCourse) — pre-filled to right now
  // so the form starts valid rather than forcing an extra click.
  const [opensAt, setOpensAt] = useState(() => nowLocal());
  const [closesAt, setClosesAt] = useState("");
  const minDate = nowLocal();
  const str = useStr();

  const dateError = closesAt && closesAt <= opensAt;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !opensAt || dateError) return;
    createCourse.mutate(
      {
        title: title.trim(), category_id: categoryId || null,
        opens_at: localToIso(opensAt), closes_at: closesAt ? localToIso(closesAt) : null,
      },
      {
        onSuccess: () => {
          setTitle(""); setOpensAt(nowLocal()); setClosesAt("");
          onOpenChange(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{str("admin_courses.new_course")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3.5 p-6">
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

          <Button type="submit" disabled={createCourse.isPending || !opensAt || !!dateError}>
            {createCourse.isPending ? str("admin_courses.creating") : str("admin_courses.create_and_add_modules")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function CoursesPage() {
  const { data: courses, isLoading, isError } = useCourses();
  const { data: categories } = useCategories();
  const { data: currentUser } = useCurrentUser();
  const del = useDeleteCourse();

  // Each backed by its own require_capability gate on the server
  // (courses.manage / categories.manage / courses.assign) — a custom role
  // granted one of these should see exactly that control, not all-or-
  // nothing based on being Org Admin/Super Admin.
  const canManageCourses = hasCapability(currentUser, "courses.manage");
  const canManageCategories = hasCapability(currentUser, "categories.manage");
  const canAssignCourses = hasCapability(currentUser, "courses.assign");
  // "View Course" on a card: an Org Admin can preview any course; anyone
  // else needs courses.manage AND to be that specific course's own
  // Course Teacher — same population course_preview_service.require_preview_access
  // enforces server-side, just resolved per-card here.
  const isOrgAdmin = !!currentUser && (currentUser.role === "org_admin" || currentUser.role === "super_admin");

  const [filter, setFilter] = useState("All");
  const [managingCats, setManagingCats] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [assigningCourseId, setAssigningCourseId] = useState<string | null>(null);
  const [bulkAssignIds, setBulkAssignIds] = useState<string[] | null>(null);
  const str = useStr();

  const catNames = ["All", ...(categories?.map((c) => c.name) ?? [])];
  const shown = filter === "All" ? courses : courses?.filter((c) => c.category_name === filter);

  const toggleSelect = (id: string) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const clearSelection = () => { setSelected([]); setSelectMode(false); };

  const bulkDelete = () => {
    if (!confirm(str("admin_courses.bulk_delete_confirm", { count: selected.length }))) return;
    selected.forEach((id) => del.mutate(id));
    clearSelection();
  };

  return (
    <div className="p-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {catNames.map((c) => (
            <button
              key={c}
              onClick={() => setFilter(c)}
              className={`flex-shrink-0 rounded-full border px-3.5 py-1.5 text-xs ${
                filter === c ? "border-ink bg-ink text-white" : "border-line text-ink-soft"
              }`}
            >
              {c === "All" ? str("admin_courses.all_categories") : c}
            </button>
          ))}
        </div>
        <div className="flex flex-shrink-0 gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => { if (selectMode) clearSelection(); else setSelectMode(true); }}
          >
            {selectMode ? str("admin_courses.cancel") : str("admin_courses.select")}
          </Button>
          {canManageCategories && (
            <Button variant="secondary" size="sm" onClick={() => setManagingCats(!managingCats)}>
              <Tag className="h-3.5 w-3.5" /> {managingCats ? str("admin_courses.categories_done") : str("admin_courses.categories")}
            </Button>
          )}
          {canManageCourses && (
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" /> {str("admin_courses.import")}
            </Button>
          )}
          {canManageCourses && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> {str("admin_courses.new_course")}
            </Button>
          )}
        </div>
      </div>

      {selectMode && selected.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-lg bg-ink px-4 py-2.5">
          <span className="text-xs text-white">{str("admin_courses.selected_count", { count: selected.length })}</span>
          {canAssignCourses && (
            <button onClick={() => setBulkAssignIds(selected)} className="rounded-md bg-white/15 px-2.5 py-1 text-xs text-white">
              {str("admin_courses.assign_to_teams")}
            </button>
          )}
          {canManageCourses && (
            <button onClick={bulkDelete} className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-danger-soft">
              <Trash2 className="h-3 w-3" /> {str("admin_courses.delete_selected")}
            </button>
          )}
          <button onClick={clearSelection} className="ml-auto">
            <X className="h-3.5 w-3.5 text-white/60" />
          </button>
        </div>
      )}

      {managingCats && <CategoryManager categories={categories ?? []} />}

      {isLoading && <p className="text-sm text-ink-faint">{str("admin_courses.loading")}</p>}
      {isError && <p className="text-sm text-danger">{str("admin_courses.load_error")}</p>}

      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
        {shown?.map((c) => (
          <CourseCard
            key={c.id}
            course={c}
            categories={categories ?? []}
            canManage={canManageCourses}
            canAssign={canAssignCourses}
            canPreview={isOrgAdmin || (!!currentUser && c.teacher_user_ids.includes(currentUser.id))}
            selected={selected.includes(c.id)}
            onToggleSelect={selectMode ? toggleSelect : null}
            onAssign={setAssigningCourseId}
          />
        ))}
        {shown?.length === 0 && <p className="text-sm text-ink-faint">{str("admin_courses.no_courses_in_category")}</p>}
      </div>

      <CreateCourseDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ImportCourseDialog open={importOpen} onOpenChange={setImportOpen} />
      {assigningCourseId && <AssignModal courseId={assigningCourseId} onClose={() => setAssigningCourseId(null)} />}
      {bulkAssignIds && <AssignModal courseIds={bulkAssignIds} onClose={() => { setBulkAssignIds(null); clearSelection(); }} />}
    </div>
  );
}
