"use client";
import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import {
  useCourseGroups, useCreateCourseGroup, useUpdateCourseGroup, useDeleteCourseGroup,
} from "@/lib/hooks/use-courses";
import { cn, isoToLocal, localToIso } from "@/lib/utils";
import type { CourseGroup, EnrolledLearner } from "@/lib/types";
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

/** One group's own card — rename, member picker, optional group-wide due
 * date, delete. Every field change saves immediately (PATCH), same
 * "no separate Save button" convention as the due-date editor in the
 * Participants tab below — a group is a small enough object that a
 * draft-until-save step would just be friction. */
function GroupCard({
  group, enrolled, onUpdate, onDelete, saving,
}: {
  group: CourseGroup;
  enrolled: EnrolledLearner[];
  onUpdate: (patch: { name?: string; member_user_ids?: string[]; due_at?: string | null }) => void;
  onDelete: () => void;
  saving: boolean;
}) {
  const [name, setName] = useState(group.name);
  const [pickerOpen, setPickerOpen] = useState(false);
  const members = new Set(group.member_user_ids);
  const str = useStr();

  return (
    <div className="rounded-lg border border-line-soft bg-paper p-3">
      <div className="mb-2 flex items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => { if (name.trim() && name !== group.name) onUpdate({ name: name.trim() }); }}
          className="h-7 flex-1 rounded-md border border-line bg-surface px-2 text-[12.5px] font-medium text-ink outline-none focus-visible:border-primary"
        />
        <button onClick={onDelete} className="rounded-md p-1 text-ink-faint hover:text-danger" title={str("course.group_delete_tooltip")}>
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10.5px] text-ink-faint">{str("course.group_member_count", { count: group.member_count })}</p>
        <button onClick={() => setPickerOpen((v) => !v)} className="text-[11px] text-primary">
          {pickerOpen ? str("course.group_done_button") : str("course.group_edit_members_button")}
        </button>
      </div>

      {pickerOpen && (
        <div className="mb-2 max-h-40 overflow-y-auto rounded-md border border-line-soft">
          {enrolled.length === 0 && <p className="p-2 text-[11px] text-ink-faint">{str("course.group_no_one_enrolled")}</p>}
          {enrolled.map((e) => {
            const checked = members.has(e.user_id);
            return (
              <label key={e.user_id} className="flex items-center gap-2 border-b border-line-soft px-2 py-1.5 text-[11.5px] text-ink-soft last:border-b-0">
                <input
                  type="checkbox" checked={checked}
                  onChange={() => {
                    const next = new Set(members);
                    if (checked) next.delete(e.user_id); else next.add(e.user_id);
                    onUpdate({ member_user_ids: Array.from(next) });
                  }}
                />
                {e.name} <span className="text-ink-faint">· {e.email}</span>
              </label>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-line-soft pt-2">
        <div>
          <p className="text-[11px] text-ink">{str("course.group_due_date_label")}</p>
          <p className="text-[10px] text-ink-faint">{str("course.group_due_date_note")}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="datetime-local"
            value={isoToLocal(group.due_at)}
            onChange={(e) => onUpdate({ due_at: e.target.value ? localToIso(e.target.value) : null })}
            className="h-7 rounded-md border border-line px-1.5 text-[11px]"
          />
          {group.due_at && (
            <button onClick={() => onUpdate({ due_at: null })} className="text-[10.5px] text-primary">{str("course.group_clear_button")}</button>
          )}
        </div>
      </div>
      {saving && <p className="mt-1.5 text-[10px] text-ink-faint">{str("common.saving")}</p>}
    </div>
  );
}

/** Groups/cohorts inside this course — create, rename, pick members, set
 * an optional group-wide due date, delete. Lives in the course's "More"
 * tab, Org Admin only (see courses.py's group routes). A collapsible
 * sub-section (chevron toggles open/closed) rather than always-expanded
 * — same accordion shape as the Org Settings page's own sections. Starts
 * open so existing behavior doesn't change for anyone who's never
 * collapsed it. */
export function GroupsPanel({ courseId, enrolled }: { courseId: string; enrolled: EnrolledLearner[] }) {
  const heading = useUIString("course.groups_heading");
  const str = useStr();
  const { data: groups, isLoading } = useCourseGroups(courseId);
  const createGroup = useCreateCourseGroup(courseId);
  const updateGroup = useUpdateCourseGroup(courseId);
  const deleteGroup = useDeleteCourseGroup(courseId);
  const [newName, setNewName] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [open, setOpen] = useState(true);

  const update = (groupId: string, patch: { name?: string; member_user_ids?: string[]; due_at?: string | null }) => {
    setSavingId(groupId);
    updateGroup.mutate({ groupId, body: patch }, { onSettled: () => setSavingId(null) });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 p-4 text-left"
      >
        <span className="text-xs font-medium text-ink-faint">{heading}</span>
        <ChevronDown size={14} className={cn("flex-shrink-0 text-ink-faint transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="px-4 pb-4">
          <p className="mb-3 text-[10.5px] text-ink-faint">
            {str("course.groups_desc")}
          </p>

          {isLoading && <p className="text-xs text-ink-faint">{str("common.loading")}</p>}

          <div className="mb-3 flex flex-col gap-2">
            {(groups ?? []).map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                enrolled={enrolled}
                saving={savingId === g.id}
                onUpdate={(patch) => update(g.id, patch)}
                onDelete={() => { if (confirm(str("course.group_delete_confirm", { name: g.name }))) deleteGroup.mutate(g.id); }}
              />
            ))}
            {groups && groups.length === 0 && (
              <p className="text-xs text-ink-faint">{str("course.groups_none_yet")}</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              createGroup.mutate({ name: newName.trim() }, { onSuccess: () => setNewName("") });
            }}
            className="flex gap-2"
          >
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={str("course.group_new_name_placeholder")}
              className="h-8 flex-1 rounded-md border border-line px-2 text-xs outline-none focus-visible:border-primary"
            />
            <button
              type="submit"
              disabled={!newName.trim() || createGroup.isPending}
              className="flex items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-white disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> {str("course.group_add_button")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
