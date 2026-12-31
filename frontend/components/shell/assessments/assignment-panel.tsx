"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTeams } from "@/lib/hooks/use-teams";
import { useCourseGroupsAdmin } from "@/lib/hooks/use-course-groups-admin";
import { useCourses } from "@/lib/hooks/use-courses";
import { useUsers } from "@/lib/hooks/use-users";
import {
  useAssignments, useCreateAssignment, useUpdateAssignment, usePublishAssignment, useDeleteAssignment,
} from "@/lib/hooks/use-assessments";
import { isoToLocal, localToIso } from "@/lib/utils";
import type { AssessmentAssignment, AssessmentAssignmentInput, AssignmentTargetInput, AssignmentTargetType } from "@/lib/types";

function selectClass() {
  return "h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs outline-none focus-visible:border-primary";
}

// "all_users" and "user" are no longer rows in this list — they're the
// dedicated All-Users-checkbox/individual-user-checklist UI below
// (TargetRow only ever builds team/group/course rows now). Both labels
// stay in targetLabelKey, since AssignmentsPanel's own read-only list
// still needs to render an EXISTING all_users/user target the old way
// (an assignment created before this change, or one just saved by the
// new UI, still comes back from the API as plain target rows).
const TARGET_TYPES: AssignmentTargetType[] = ["team", "group", "course"];

function targetLabelKey(t: AssignmentTargetType) {
  return {
    all_users: "admin_assessments.target_all_users", team: "admin_assessments.target_team",
    group: "admin_assessments.target_group", course: "admin_assessments.target_course", user: "admin_assessments.target_user",
  }[t];
}

function blankAssignment(): AssessmentAssignmentInput {
  return { start_at: null, due_at: null, end_at: null, late_submission_allowed: false, max_attempts_override: null, targets: [] };
}

/** One Team/Group/Course target row — a select for the type plus a
 * second select to pick which one (the same dedup-by-set-union
 * resolution happens server-side regardless of how many targets/types
 * overlap — see assessment_assignment_service.resolve_eligible_user_ids).
 * ALL_USERS/USER targets are handled by the dedicated checkbox/checklist
 * above this list instead — see AssignmentDialog. */
function TargetRow({
  target, onChange, onRemove, str,
}: {
  target: AssignmentTargetInput; onChange: (t: AssignmentTargetInput) => void; onRemove: () => void;
  str: (key: string) => string;
}) {
  const { data: teams } = useTeams();
  const { data: groups } = useCourseGroupsAdmin();
  const { data: courses } = useCourses();

  const options =
    target.target_type === "team" ? teams?.map((t) => ({ id: t.id, label: t.name })) :
    target.target_type === "group" ? groups?.map((g) => ({ id: g.id, label: g.name })) :
    target.target_type === "course" ? courses?.map((c) => ({ id: c.id, label: c.title })) :
    undefined;

  return (
    <div className="flex items-center gap-2">
      <select
        value={target.target_type}
        onChange={(e) => onChange({ target_type: e.target.value as AssignmentTargetType, target_id: null })}
        className={selectClass()}
      >
        {TARGET_TYPES.map((t) => <option key={t} value={t}>{str(targetLabelKey(t))}</option>)}
      </select>
      {options && (
        <select value={target.target_id ?? ""} onChange={(e) => onChange({ ...target, target_id: e.target.value || null })} className={selectClass()}>
          <option value="">{str("admin_assessments.target_pick_placeholder")}</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      )}
      <button type="button" onClick={onRemove} className="flex-shrink-0"><Trash2 className="h-3.5 w-3.5 text-ink-faint" /></button>
    </div>
  );
}

/** All Users checkbox + (when unchecked) a multi-select checklist of
 * individual users — replaces the old "pick target type → User → pick
 * one user → Add Target again for the next one" flow with the one the
 * org admin asked for: check "All Users" and everyone gets access, or
 * leave it unchecked and tick exactly the users who should. Team/Group/
 * Course targeting is untouched (still the row-based list above/below
 * this), so an admin can still combine e.g. "all users in Team X" with
 * a hand-picked user list if they want both. */
function UserTargetPicker({
  allUsers, onAllUsersChange, selectedUserIds, onSelectedUserIdsChange, str,
}: {
  allUsers: boolean; onAllUsersChange: (v: boolean) => void;
  selectedUserIds: Set<string>; onSelectedUserIdsChange: (next: Set<string>) => void;
  str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: users } = useUsers();
  const [search, setSearch] = useState("");
  const toggleUser = (id: string) => {
    const next = new Set(selectedUserIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    onSelectedUserIdsChange(next);
  };

  // A plain scrollable list doesn't hold up once an org has hundreds/
  // thousands of users — filter client-side by name or email so
  // picking a handful of people out of a big org doesn't mean
  // scrolling through all of them first.
  const q = search.trim().toLowerCase();
  const filteredUsers = q
    ? users?.filter((u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    : users;

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-xs font-medium text-ink">
        <input type="checkbox" checked={allUsers} onChange={(e) => onAllUsersChange(e.target.checked)} className="h-3.5 w-3.5" />
        {str("admin_assessments.target_all_users")}
      </label>
      {!allUsers && (
        <div className="flex flex-col gap-1.5">
          <Input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder={str("admin_assessments.search_users_placeholder")}
            className="h-8 text-xs"
          />
          {selectedUserIds.size > 0 && (
            <p className="text-[11px] text-ink-faint">{str("admin_assessments.selected_users_count_label", { count: selectedUserIds.size })}</p>
          )}
          <div className="flex max-h-40 flex-col gap-1 overflow-auto rounded-lg border border-line bg-surface p-2">
            {filteredUsers?.length ? filteredUsers.map((u) => (
              <label key={u.id} className="flex items-center gap-2 text-xs text-ink-soft">
                <input type="checkbox" checked={selectedUserIds.has(u.id)} onChange={() => toggleUser(u.id)} className="h-3.5 w-3.5" />
                <span>{u.full_name} <span className="text-ink-faint">({u.email})</span></span>
              </label>
            )) : <p className="text-[11px] text-ink-faint">{str("users_admin.no_users_match_search")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function AssignmentDialog({
  open, onOpenChange, assessmentId, existing, str,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; assessmentId: string;
  existing: AssessmentAssignment | null; str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const create = useCreateAssignment();
  const update = useUpdateAssignment();
  const mutation = existing ? update : create;

  // Team/Group/Course rows only now — all_users/user targets are the
  // dedicated checkbox/checklist below instead (see UserTargetPicker).
  const [targets, setTargets] = useState<AssignmentTargetInput[]>(
    existing ? existing.targets.filter((t) => t.target_type === "team" || t.target_type === "group" || t.target_type === "course").map((t) => ({ target_type: t.target_type, target_id: t.target_id })) : [],
  );
  const [allUsers, setAllUsers] = useState(existing ? existing.targets.some((t) => t.target_type === "all_users") : false);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(
    new Set(existing ? existing.targets.filter((t) => t.target_type === "user" && t.target_id).map((t) => t.target_id as string) : []),
  );
  const [startAt, setStartAt] = useState(existing?.start_at ? isoToLocal(existing.start_at) : "");
  const [dueAt, setDueAt] = useState(existing?.due_at ? isoToLocal(existing.due_at) : "");
  const [endAt, setEndAt] = useState(existing?.end_at ? isoToLocal(existing.end_at) : "");
  const [lateOk, setLateOk] = useState(existing?.late_submission_allowed ?? false);
  const [maxOverride, setMaxOverride] = useState<string>(existing?.max_attempts_override?.toString() ?? "");

  const hasAnyTarget = allUsers || selectedUserIds.size > 0 || targets.length > 0;

  const submit = () => {
    if (!hasAnyTarget) return;
    const userTargets: AssignmentTargetInput[] = allUsers
      ? [{ target_type: "all_users", target_id: null }]
      : [...selectedUserIds].map((id) => ({ target_type: "user" as const, target_id: id }));
    const body: AssessmentAssignmentInput = {
      start_at: startAt ? localToIso(startAt) : null, due_at: dueAt ? localToIso(dueAt) : null,
      end_at: endAt ? localToIso(endAt) : null, late_submission_allowed: lateOk,
      max_attempts_override: maxOverride === "" ? null : Number(maxOverride), targets: [...userTargets, ...targets],
    };
    if (existing) {
      update.mutate({ id: existing.id, body }, { onSuccess: () => onOpenChange(false) });
    } else {
      create.mutate({ assessmentId, body }, { onSuccess: () => onOpenChange(false) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{str("admin_assessments.new_assignment")}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3 p-6">
          {mutation.isError && <p className="text-xs text-danger">{str("admin_assessments.assignment_error")}</p>}

          <p className="text-[11px] text-ink-soft">{str("admin_assessments.target_type_label")}</p>
          <UserTargetPicker
            allUsers={allUsers} onAllUsersChange={setAllUsers}
            selectedUserIds={selectedUserIds} onSelectedUserIdsChange={setSelectedUserIds}
            str={str}
          />

          <div className="flex flex-col gap-1.5">
            {targets.map((t, i) => (
              <TargetRow
                key={i} target={t} str={str}
                onChange={(next) => setTargets((prev) => prev.map((p, pi) => (pi === i ? next : p)))}
                onRemove={() => setTargets((prev) => prev.filter((_, pi) => pi !== i))}
              />
            ))}
            <button
              type="button"
              onClick={() => setTargets((prev) => [...prev, { target_type: "team", target_id: null }])}
              className="flex items-center gap-1 self-start text-[11px] text-primary"
            >
              <Plus className="h-3 w-3" /> {str("admin_assessments.add_target")}
            </button>
            {!hasAnyTarget && <p className="text-xs text-danger">{str("admin_assessments.need_one_target_error")}</p>}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.start_at_label")}</p>
              <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary" />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.due_at_label")}</p>
              <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary" />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.end_at_label")}</p>
              <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary" />
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 text-xs text-ink-soft">
            {str("admin_assessments.late_submission_label")}
            <Switch checked={lateOk} onCheckedChange={setLateOk} />
          </label>
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.max_attempts_override_label")}</p>
            <Input type="number" min={1} value={maxOverride} onChange={(e) => setMaxOverride(e.target.value)} className="h-9 w-32 text-xs" />
          </div>
          <Button type="button" onClick={submit} disabled={mutation.isPending || !hasAnyTarget}>
            {mutation.isPending ? str("admin_assessments.saving_assignment") : str("admin_assessments.save_assignment")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AssignmentsPanel({
  assessmentId, assessmentStatus, str,
}: {
  assessmentId: string; assessmentStatus: string; str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: assignments, isLoading } = useAssignments(assessmentId);
  const publish = usePublishAssignment();
  const del = useDeleteAssignment();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AssessmentAssignment | null>(null);

  const availabilityLabel = (a: AssessmentAssignment) => {
    const key = {
      draft: "assessments.status_draft", scheduled: "admin_assessments.availability_scheduled",
      active: "admin_assessments.availability_active", closed: "admin_assessments.availability_closed",
    }[a.availability_state];
    return key ? str(key) : a.availability_state;
  };

  return (
    <div className="flex flex-col gap-4">
      {assessmentStatus !== "published" && (
        <p className="rounded-lg bg-amber-soft px-3 py-2 text-xs text-amber">{str("admin_assessments.publish_first_hint")}</p>
      )}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-ink">{str("admin_assessments.assignments_heading")}</h3>
        <Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }} disabled={assessmentStatus !== "published"}>
          <Plus className="h-3.5 w-3.5" /> {str("admin_assessments.new_assignment")}
        </Button>
      </div>

      {isLoading && <p className="text-xs text-ink-faint">{str("assessments.loading")}</p>}
      {!isLoading && assignments?.length === 0 && <p className="text-xs text-ink-faint">{str("admin_assessments.no_assignments_yet")}</p>}

      <div className="flex flex-col gap-2">
        {assignments?.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-medium ${a.status === "published" ? "bg-success-soft text-success" : "bg-line-soft text-ink-soft"}`}>
                  {str(a.status === "published" ? "admin_assessments.assignment_status_published" : "admin_assessments.assignment_status_draft")}
                </span>
                <span className="text-ink-faint">{availabilityLabel(a)}</span>
                <span className="text-ink-faint">{str("admin_assessments.eligible_count_label", { count: a.eligible_user_count })}</span>
              </div>
              <div className="text-[11px] text-ink-faint">
                {a.targets.map((t) => str(targetLabelKey(t.target_type))).join(", ")}
              </div>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              {a.status === "draft" && (
                <Button size="sm" variant="secondary" onClick={() => publish.mutate(a.id)} disabled={publish.isPending}>
                  {str("admin_assessments.publish_assignment")}
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => { setEditing(a); setDialogOpen(true); }}>
                {str("assessments.action_edit")}
              </Button>
              <Button
                size="sm" variant="ghost"
                onClick={() => { if (confirm(str("admin_assessments.delete_assignment_confirm"))) del.mutate({ id: a.id, assessmentId }); }}
              >
                <Trash2 className="h-3.5 w-3.5 text-danger" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {dialogOpen && (
        <AssignmentDialog open={dialogOpen} onOpenChange={setDialogOpen} assessmentId={assessmentId} existing={editing} str={str} />
      )}
    </div>
  );
}
