"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCourseParticipantSuspensions, useSuspendCourseParticipant, useUnsuspendCourseParticipant,
} from "@/lib/hooks/use-courses";
import { localToIso, nowLocal } from "@/lib/utils";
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
 * The Participants list's Suspend action, for one (course, user) pair —
 * any role, see backend CourseSuspension's docstring. This is a log, not
 * a toggle: a currently-active suspension (history row with
 * active_now=true) shows an "End suspension now" action instead of the
 * Suspend form, and every past period stays listed below either way —
 * "kab se kab tak suspend tha" is exactly this course_suspensions
 * history, never overwritten.
 */
export function SuspendParticipantModal({
  courseId, userId, userName, onClose,
}: { courseId: string; userId: string; userName: string; onClose: () => void }) {
  const str = useStr();
  const { data: history, isLoading } = useCourseParticipantSuspensions(courseId, userId);
  const suspend = useSuspendCourseParticipant(courseId);
  const unsuspend = useUnsuspendCourseParticipant(courseId);

  const [suspendedFrom, setSuspendedFrom] = useState(nowLocal());
  const [suspendedUntil, setSuspendedUntil] = useState("");

  const active = history?.find((h) => h.active_now) ?? null;

  const submit = () => {
    suspend.mutate({
      userId, suspendedFrom: localToIso(suspendedFrom),
      suspendedUntil: suspendedUntil ? localToIso(suspendedUntil) : null,
    });
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{str("course.suspend_modal_title", { name: userName })}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-6">
          {active ? (
            <div className="mb-5 rounded-lg border border-line bg-line-soft/40 p-3">
              <div className="mb-1 text-[11.5px] font-medium text-ink">{str("course.status_suspended")}</div>
              <div className="mb-3 text-[11px] text-ink-faint">
                {active.suspended_until
                  ? str("course.suspend_history_row_closed", {
                      from: new Date(active.suspended_from).toLocaleString(),
                      until: new Date(active.suspended_until).toLocaleString(),
                    })
                  : str("course.suspend_history_row_ongoing", { from: new Date(active.suspended_from).toLocaleString() })}
              </div>
              <Button
                size="sm" variant="secondary" disabled={unsuspend.isPending}
                onClick={() => {
                  if (confirm(str("course.unsuspend_confirm", { name: userName }))) unsuspend.mutate(userId);
                }}
              >
                {str("course.unsuspend_button")}
              </Button>
            </div>
          ) : (
            <div className="mb-5 flex flex-col gap-3">
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("course.suspend_from_label")}</Label>
                <Input
                  type="datetime-local" value={suspendedFrom} onChange={(e) => setSuspendedFrom(e.target.value)}
                  className="w-full"
                />
              </div>
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("course.suspend_until_label")}</Label>
                <Input
                  type="datetime-local" value={suspendedUntil} onChange={(e) => setSuspendedUntil(e.target.value)}
                  min={suspendedFrom} className="w-full"
                />
                <p className="mt-1 text-[10.5px] text-ink-faint">{str("course.suspend_until_hint")}</p>
              </div>
              {suspend.isError && (
                <p className="text-[11.5px] text-danger">
                  {(suspend.error as any)?.message || str("course.suspend_generic_error")}
                </p>
              )}
              <div className="flex gap-2">
                <Button size="sm" disabled={suspend.isPending} onClick={submit}>
                  {str("course.suspend_submit_button")}
                </Button>
                <Button size="sm" variant="secondary" onClick={onClose}>
                  {str("course.suspend_cancel_button")}
                </Button>
              </div>
            </div>
          )}

          <div className="border-t border-line pt-3">
            <div className="mb-1.5 text-[11.5px] font-medium text-ink-soft">{str("course.suspend_history_heading")}</div>
            {isLoading && <p className="text-[11px] text-ink-faint">{str("common.loading")}</p>}
            {!isLoading && (history?.length ?? 0) === 0 && (
              <p className="text-[11px] text-ink-faint">{str("course.suspend_history_empty")}</p>
            )}
            <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
              {history?.map((h) => (
                <div key={h.id} className="flex items-center justify-between text-[11px] text-ink-faint">
                  <span>
                    {h.suspended_until
                      ? str("course.suspend_history_row_closed", {
                          from: new Date(h.suspended_from).toLocaleString(),
                          until: new Date(h.suspended_until).toLocaleString(),
                        })
                      : str("course.suspend_history_row_ongoing", { from: new Date(h.suspended_from).toLocaleString() })}
                  </span>
                  {h.active_now && (
                    <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-[9.5px] text-danger">
                      {str("course.status_suspended")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
