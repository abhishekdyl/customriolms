"use client";
import { use, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import {
  useCourseGroupsAdmin, useCreateCourseGroupAdmin, useAssignCourseGroup, useDeleteCourseGroupAdmin,
} from "@/lib/hooks/use-course-groups-admin";
import { useCourses } from "@/lib/hooks/use-courses";
import { ApiError } from "@/lib/api-client";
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

/** Course Groups — org-wide now (was only ever reachable 2 clicks deep,
 * nested inside one course's own "Groups" tab). A group can be created
 * independent of any course here and assigned to one later, or
 * unassigned back to independent — see
 * lib/hooks/use-course-groups-admin.ts. The per-course "Groups" tab
 * (editing membership/due date for a group already assigned to THAT
 * course) stays exactly as it was; this page is purely the "which
 * groups exist, and which course (if any) each one belongs to" view +
 * the create/assign/unassign/delete lifecycle around that. */
export default function CourseGroupsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const str = useStr();
  const pageTitle = useUIString("nav.course_groups");
  const { data: groups, isLoading } = useCourseGroupsAdmin();
  const { data: courses } = useCourses();
  const create = useCreateCourseGroupAdmin();
  const assign = useAssignCourseGroup();
  const del = useDeleteCourseGroupAdmin();

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [courseId, setCourseId] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reset = () => { setAdding(false); setName(""); setCourseId(""); setCreateError(null); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    create.mutate(
      { name: name.trim(), course_id: courseId || null },
      {
        onSuccess: reset,
        onError: (err) => setCreateError(err instanceof ApiError ? err.message : str("course_groups.create_error")),
      }
    );
  };

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
        {!adding && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" /> {str("course_groups.new_group")}
          </Button>
        )}
      </div>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
      <p className="mb-6 text-sm text-ink-faint">{str("course_groups.page_description")}</p>

      {adding && (
        <form onSubmit={submit} className="mb-6 flex max-w-xl flex-col gap-3 rounded-[10px] border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-ink">{str("course_groups.new_group")}</span>
            <button type="button" onClick={reset} className="text-ink-faint"><X size={14} /></button>
          </div>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={str("course_groups.name_placeholder")} autoFocus />
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
          >
            <option value="">{str("course_groups.independent_option")}</option>
            {courses?.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          {createError && <p className="text-[12px] text-danger">{createError}</p>}
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              {create.isPending ? str("course_groups.creating") : str("course_groups.create_group")}
            </Button>
            <button type="button" onClick={reset} className="text-[12.5px] text-ink-faint">{str("users_admin.cancel")}</button>
          </div>
        </form>
      )}

      {isLoading && <p className="text-sm text-ink-faint">{str("course_groups.loading")}</p>}

      <div className="flex flex-col gap-2">
        {groups?.map((g) => (
          <div key={g.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4">
            <div className="flex-1">
              <div className="text-sm font-medium text-ink">{g.name}</div>
              <div className="text-xs text-ink-faint">
                {str("course_groups.member_count", { count: g.member_count })}
              </div>
            </div>
            <select
              value={g.course_id ?? ""}
              onChange={(e) => assign.mutate({ id: g.id, course_id: e.target.value || null })}
              disabled={assign.isPending}
              className="h-9 w-56 flex-shrink-0 rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary"
            >
              <option value="">{str("course_groups.independent_option")}</option>
              {courses?.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            {confirmDeleteId === g.id ? (
              <div className="flex flex-shrink-0 items-center gap-2">
                <span className="text-xs text-ink-soft">{str("course_groups.delete_confirm")}</span>
                <button onClick={() => { del.mutate(g.id); setConfirmDeleteId(null); }} className="text-danger text-xs font-medium">
                  {str("users_admin.confirm")}
                </button>
                <button onClick={() => setConfirmDeleteId(null)} className="text-xs text-ink-faint">{str("users_admin.cancel")}</button>
              </div>
            ) : (
              <button
                title={str("course_groups.delete_tooltip")}
                onClick={() => setConfirmDeleteId(g.id)}
                className="flex-shrink-0 rounded-md p-1.5 text-ink-faint hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        {groups?.length === 0 && !isLoading && <p className="text-sm text-ink-faint">{str("course_groups.no_groups_yet")}</p>}
      </div>
    </div>
  );
}
