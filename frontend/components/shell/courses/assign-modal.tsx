"use client";
import { useState } from "react";
import { Check, BookOpen, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTeams } from "@/lib/hooks/use-teams";
import { useUsers } from "@/lib/hooks/use-users";
import { useCourses, useAssignCourse, useBulkAssignCourses, useSetParticipantRole } from "@/lib/hooks/use-courses";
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

/**
 * Ported from AssignCourseModal in lms_screens.jsx — single course,
 * preselected course, or a bulk list from the Courses list's select
 * mode all go through this one component.
 *
 * The Individuals tab is a search-to-select combobox (type a name/email,
 * pick from the filtered list, picked ones become removable chips above
 * the search box and drop out of the dropdown) rather than a scroll-and-
 * checkbox list — the same shape as Moodle's own "Enrolment options"
 * user picker. The "Assign role" dropdown next to it only applies when
 * there's one definite course (bulkIds' multi-course case is the only
 * one skipped), and reuses the existing per-course set_participant_role
 * endpoint — one
 * PATCH per selected individual, fired after the assign itself succeeds,
 * same as how the CSV bulk-enrol's "role" column promotes matched rows.
 */
export function AssignModal({
  courseId,
  courseIds,
  onClose,
}: {
  courseId?: string;
  courseIds?: string[];
  onClose: () => void;
}) {
  const { data: allCourses } = useCourses();
  const { data: teams } = useTeams();
  const { data: users } = useUsers();
  const str = useStr();

  const bulkIds = courseIds && courseIds.length > 1 ? courseIds : null;
  const hasPreselection = !!(courseIds && courseIds.length > 0) || !!courseId;
  const [pickedCourseId, setPickedCourseId] = useState(courseId || courseIds?.[0] || "");
  const [target, setTarget] = useState<"teams" | "users">("teams");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [userIds, setUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  // Only meaningful (and only shown) for a single, already-known course —
  // "Teacher" is a per-course label, so bulk/course-picker flows (where
  // there isn't one definite course yet) skip this entirely.
  const [individualRole, setIndividualRole] = useState<"learner" | "teacher">("learner");
  const [done, setDone] = useState(false);

  const showCoursePicker = !hasPreselection;
  const targetCourseIds = bulkIds || [pickedCourseId];
  // "Teacher" is a per-course label — there just needs to be one definite
  // course (pickedCourseId), whether it arrived preselected or was picked
  // from the dropdown above. Only the multi-course bulk-assign flow has
  // no single course to promote someone's role on.
  const canAssignRole = !bulkIds;

  const assignOne = useAssignCourse(pickedCourseId);
  const assignBulk = useBulkAssignCourses();
  const setRole = useSetParticipantRole(pickedCourseId);
  const isPending = assignOne.isPending || assignBulk.isPending || setRole.isPending;

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const course = allCourses?.find((c) => c.id === pickedCourseId);
  const recipientCount = teamIds.length + userIds.length;
  const selectedUsers = userIds.map((id) => users?.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => !!u);
  const searchMatches = (users ?? [])
    .filter((u) => !userIds.includes(u.id))
    .filter((u) => {
      const q = userSearch.trim().toLowerCase();
      return !q || u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    })
    .slice(0, 8);

  const submit = () => {
    if (recipientCount === 0) return;
    const onSuccess = async () => {
      if (canAssignRole && individualRole === "teacher") {
        // Best-effort, one PATCH per selected individual — matches each
        // row's existing per-course role toggle exactly, no new backend
        // endpoint needed.
        await Promise.all(userIds.map((uid) => setRole.mutateAsync({ userId: uid, asRole: "teacher" })));
      }
      setDone(true);
      setTimeout(onClose, 1100);
    };
    if (bulkIds) {
      assignBulk.mutate({ course_ids: targetCourseIds, team_ids: teamIds, user_ids: userIds }, { onSuccess });
    } else {
      assignOne.mutate({ team_ids: teamIds, user_ids: userIds }, { onSuccess });
    }
  };

  const open = !!courseId || !!(courseIds && courseIds.length > 0);

  if (done) {
    return (
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent>
          <div className="flex flex-col items-center p-8 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft">
              <Check className="h-5 w-5 text-success" />
            </div>
            <div className="mb-1 font-head text-base text-ink">{str("course.assign_modal_done_heading")}</div>
            <div className="text-xs text-ink-faint">
              {str("course.assign_modal_done_summary", { what: bulkIds ? str("course.assign_modal_done_summary_bulk", { count: bulkIds.length }) : (course?.title ?? ""), count: recipientCount })}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{bulkIds ? str("course.assign_modal_title_bulk", { count: bulkIds.length }) : str("course.assign_modal_title_single")}</DialogTitle>
        </DialogHeader>
        <div className="p-6">
          {showCoursePicker && (
            <div className="mb-4">
              <p className="mb-1.5 text-[11.5px] text-ink-soft">{str("course.assign_modal_course_label")}</p>
              <select
                value={pickedCourseId}
                onChange={(e) => setPickedCourseId(e.target.value)}
                className="w-full rounded-md border border-line px-2.5 py-2 text-sm"
              >
                {allCourses?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
          )}
          {!showCoursePicker && !bulkIds && (
            <div className="mb-4 flex items-center gap-2 rounded-lg bg-primary-soft px-3 py-2.5">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              <span className="text-[12.5px] font-medium text-ink">{course?.title}</span>
            </div>
          )}
          {bulkIds && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              {bulkIds.map((id) => {
                const c = allCourses?.find((x) => x.id === id);
                return (
                  <span key={id} className="rounded-full bg-primary-soft px-2.5 py-1 text-[11.5px] font-medium text-primary">
                    {c?.title}
                  </span>
                );
              })}
            </div>
          )}

          <div className="mb-4 flex rounded-lg bg-line-soft p-1">
            {(["teams", "users"] as const).map((id) => (
              <button
                key={id}
                onClick={() => setTarget(id)}
                className={`flex-1 rounded-md py-2 text-[12.5px] ${target === id ? "bg-surface font-semibold text-ink" : "text-ink-faint"}`}
              >
                {id === "teams" ? str("course.assign_modal_teams_tab") : str("course.assign_modal_individuals_tab")}
              </button>
            ))}
          </div>

          {target === "teams" ? (
            <div className="mb-5 flex flex-wrap gap-2">
              {teams?.map((t) => (
                <button
                  key={t.id}
                  onClick={() => toggle(teamIds, setTeamIds, t.id)}
                  className={`rounded-full border px-3.5 py-2 text-[12.5px] ${
                    teamIds.includes(t.id) ? "border-primary bg-primary-soft font-semibold text-primary" : "border-line text-ink-soft"
                  }`}
                >
                  {t.name}
                </button>
              ))}
              {teams?.length === 0 && <p className="text-xs text-ink-faint">{str("course.assign_modal_no_teams")}</p>}
            </div>
          ) : (
            <div className="mb-5">
              {selectedUsers.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {selectedUsers.map((u) => (
                    <span
                      key={u.id}
                      className="flex items-center gap-1.5 rounded-full bg-primary-soft py-1 pl-1 pr-2 text-[12px] font-medium text-primary"
                    >
                      <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-white">
                        {u.full_name.charAt(0).toUpperCase()}
                      </span>
                      {u.full_name}
                      <button
                        type="button"
                        onClick={() => toggle(userIds, setUserIds, u.id)}
                        className="text-primary/70 hover:text-primary"
                        aria-label={str("course.assign_modal_remove_user", { name: u.full_name })}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="relative">
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onFocus={() => setUserSearchOpen(true)}
                  onBlur={() => setUserSearchOpen(false)}
                  placeholder={str("course.assign_modal_search_placeholder")}
                  className="w-full rounded-md border border-line px-2.5 py-2 text-sm"
                />
                {userSearchOpen && (
                  <div className="absolute z-10 mt-1 max-h-[180px] w-full overflow-auto rounded-lg border border-line bg-surface shadow-md">
                    {searchMatches.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        // Keeps the search input focused (so the dropdown
                        // stays open) through the click, instead of the
                        // input's own onBlur firing first and closing it
                        // before the click is registered.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { toggle(userIds, setUserIds, u.id); setUserSearch(""); }}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-line-soft"
                      >
                        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-line-soft text-[10px] font-semibold text-ink-soft">
                          {u.full_name.charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-ink">{u.full_name}</span>
                          <span className="block truncate text-[11px] text-ink-faint">{u.email}</span>
                        </span>
                      </button>
                    ))}
                    {searchMatches.length === 0 && (
                      <p className="px-3 py-2.5 text-xs text-ink-faint">{str("course.assign_modal_no_search_matches")}</p>
                    )}
                  </div>
                )}
              </div>
              {users?.length === 0 && <p className="mt-1.5 text-xs text-ink-faint">{str("course.assign_modal_no_learners")}</p>}

              {canAssignRole && (
                <div className="mt-3.5">
                  <p className="mb-1.5 text-[11.5px] text-ink-soft">{str("course.assign_modal_role_label")}</p>
                  <select
                    value={individualRole}
                    onChange={(e) => setIndividualRole(e.target.value as "learner" | "teacher")}
                    className="w-full rounded-md border border-line px-2.5 py-2 text-sm"
                  >
                    <option value="learner">{str("course.assign_modal_role_learner")}</option>
                    <option value="teacher">{str("course.assign_modal_role_teacher")}</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <button
            onClick={submit}
            disabled={recipientCount === 0 || isPending}
            className={`w-full rounded-lg py-3 text-[13.5px] font-semibold text-white ${recipientCount === 0 ? "bg-line text-ink-faint" : "bg-primary"}`}
          >
            {isPending ? str("course.assign_modal_assigning") : str("course.assign_modal_assign_button", { count: recipientCount || "", unit: target === "teams" ? str("course.assign_modal_unit_team") : str("course.assign_modal_unit_learner") })}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
