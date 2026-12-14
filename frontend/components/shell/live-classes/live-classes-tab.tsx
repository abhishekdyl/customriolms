"use client";
import { useState } from "react";
import { Plus, Trash2, Video, Pencil, ExternalLink, MessageCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconBtn, ConfirmRow } from "@/components/shell/recognition/ui";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import {
  useCreateLiveClass, useDeleteLiveClass, useJoinLiveClass, useLiveClasses, useUpdateLiveClass,
} from "@/lib/hooks/use-live-classes";
import { usePreviewWebinarNotify, useSendWebinarNotify } from "@/lib/hooks/use-notifications";
import { WhatsAppNotifyModal } from "@/components/shell/notifications/whatsapp-notify-modal";
import type { LiveClass, LiveClassInput, LiveClassStatus } from "@/lib/types";
import { LiveClassForm } from "./live-class-form";
import { ApiError } from "@/lib/api-client";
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

const statusStyle: Record<LiveClassStatus, string> = {
  scheduled: "text-ink-soft bg-line-soft",
  live: "text-emerald bg-emerald-soft",
  ended: "text-ink-faint bg-line-soft",
};
const statusLabelKey: Record<LiveClassStatus, string> = {
  scheduled: "live_classes.status_scheduled", live: "live_classes.status_live", ended: "live_classes.status_ended",
};

function targetLabel(lc: LiveClass, str: ReturnType<typeof useStr>): string {
  if (lc.target_scope === "all") return str("live_classes.target_all");
  if (lc.target_scope === "team") return lc.team_name ? str("live_classes.target_team", { team: lc.team_name }) : str("live_classes.target_team_generic");
  if (lc.target_scope === "course") return lc.course_title ? str("live_classes.target_course", { course: lc.course_title }) : str("live_classes.target_course_generic");
  return str("live_classes.target_handpicked", { count: lc.user_ids.length });
}

function LiveClassRow({ lc, onEdit, onDelete }: { lc: LiveClass; onEdit: () => void; onDelete: () => void }) {
  const str = useStr();
  const [confirming, setConfirming] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const join = useJoinLiveClass();
  const remove = useDeleteLiveClass();
  const preview = usePreviewWebinarNotify(lc.id);
  const send = useSendWebinarNotify(lc.id);
  return (
    <div className="bg-surface border border-line rounded-[10px] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Video size={16} className="text-primary mt-0.5" />
          <div>
            <p className="text-[13.5px] font-medium text-ink">{lc.title}</p>
            <p className="text-[11.5px] text-ink-faint mt-0.5">
              {new Date(lc.scheduled_start).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              {" · "}{lc.duration_minutes} min · {lc.provider === "bigbluebutton" ? "BigBlueButton" : "Zoom"} · {targetLabel(lc, str)}
            </p>
            {lc.created_by_name && <p className="text-[11px] text-ink-faint mt-0.5">{str("live_classes.scheduled_by", { name: lc.created_by_name })}</p>}
          </div>
        </div>
        <span className={`text-[11px] font-medium px-2 py-1 rounded-full whitespace-nowrap ${statusStyle[lc.status]}`}>{str(statusLabelKey[lc.status])}</span>
      </div>

      {confirming ? (
        <div className="mt-3">
          <ConfirmRow label={str("live_classes.delete_confirm", { title: lc.title })} busy={remove.isPending}
            onConfirm={() => { remove.mutate(lc.id); setConfirming(false); }} onCancel={() => setConfirming(false)} />
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-3">
          {lc.status !== "ended" && (
            <button
              type="button" disabled={join.isPending}
              onClick={() => join.mutate(lc.id, { onSuccess: (r) => window.open(r.join_url, "_blank") })}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-[12px] font-medium disabled:opacity-60"
            >
              <ExternalLink size={12} /> {str("live_classes.start_join")}
            </button>
          )}
          {lc.recording_url && (
            <a href={lc.recording_url} target="_blank" rel="noreferrer" className="text-[12px] text-primary">{str("live_classes.view_recording")}</a>
          )}
          <div className="flex-1" />
          <IconBtn icon={MessageCircle} label={str("live_classes.notify_whatsapp_tooltip")} onClick={() => setNotifying(true)} />
          <IconBtn icon={Pencil} label={str("live_classes.edit_tooltip")} onClick={onEdit} />
          <IconBtn icon={Trash2} danger label={str("live_classes.delete_tooltip")} onClick={() => setConfirming(true)} />
        </div>
      )}
      {join.isError && <p className="text-[11.5px] text-danger mt-2">{(join.error as ApiError)?.message || str("live_classes.join_error")}</p>}

      <WhatsAppNotifyModal
        open={notifying}
        onClose={() => setNotifying(false)}
        heading={str("live_classes.notify_heading", { title: lc.title })}
        helperText={str("live_classes.notify_helper")}
        courseOptionLabel={lc.course_title ? str("live_classes.notify_course_option", { course: lc.course_title }) : undefined}
        individualOption={lc.target_scope === "individual" ? { label: str("live_classes.notify_handpicked_option", { count: lc.user_ids.length }), user_ids: lc.user_ids } : null}
        defaultScope={lc.target_scope === "team" ? "team" : lc.target_scope === "course" ? "course" : lc.target_scope === "individual" ? "individual" : "all"}
        preview={preview}
        send={send}
      />
    </div>
  );
}

export function LiveClassesTab() {
  const str = useStr();
  const { data: user } = useCurrentUser();
  const { data: classes = [], isLoading } = useLiveClasses();
  const create = useCreateLiveClass();
  const update = useUpdateLiveClass();
  const [editing, setEditing] = useState<LiveClass | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Org/Super Admin always gets "all"; a custom role scoped to their own
  // team doesn't — matches the backend's _enforce_team_scope exactly,
  // just so the dropdown doesn't offer an option the save would reject.
  const allowAllScope = user?.role === "org_admin" || user?.role === "super_admin";

  const open = editing !== null || creating;
  const close = () => { setEditing(null); setCreating(false); setFormError(null); };

  const submit = (body: LiveClassInput) => {
    setFormError(null);
    const onError = (e: unknown) => setFormError((e as ApiError)?.message || "Couldn't save this live class.");
    if (editing) update.mutate({ id: editing.id, ...body }, { onSuccess: close, onError });
    else create.mutate(body, { onSuccess: close, onError });
  };

  const sorted = [...classes].sort((a, b) => +new Date(a.scheduled_start) - +new Date(b.scheduled_start));

  return (
    <div className="max-w-[720px]">
      <p className="text-[12.5px] text-ink-faint mb-4">{str("live_classes.description")}</p>
      <div className="flex flex-col gap-2.5">
        {isLoading && <div className="text-[12.5px] text-ink-faint">Loading…</div>}
        {sorted.map((lc) => (
          <LiveClassRow key={lc.id} lc={lc} onEdit={() => setEditing(lc)} onDelete={() => {}} />
        ))}
        <button
          type="button" onClick={() => setCreating(true)}
          className="flex items-center justify-center gap-1.5 py-2.5 border-[1.5px] border-dashed border-line rounded-[10px] active:opacity-70"
        >
          <Plus size={13} className="text-primary" />
          <span className="text-[12.5px] text-primary font-medium">{str("live_classes.schedule_button")}</span>
        </button>
      </div>

      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent className="p-0">
          <DialogHeader>
            <DialogTitle>{editing ? str("live_classes.dialog_edit_title") : str("live_classes.dialog_create_title")}</DialogTitle>
          </DialogHeader>
          <LiveClassForm
            existing={editing} allowAllScope={allowAllScope}
            onSubmit={submit} onCancel={close}
            busy={create.isPending || update.isPending} error={formError}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
