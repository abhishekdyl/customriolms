"use client";
import type { ComponentType } from "react";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export function IconBtn({
  icon: Icon, onClick, danger, label,
}: { icon: ComponentType<{ size?: number; className?: string }>; onClick: () => void; danger?: boolean; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="p-1.5 rounded-md hover:bg-line-soft">
      <Icon size={14} className={danger ? "text-danger" : "text-ink-soft"} />
    </button>
  );
}

export function ConfirmRow({
  label, onConfirm, onCancel, busy, error,
}: { label: string; onConfirm: () => void; onCancel: () => void; busy?: boolean; error?: string | null }) {
  const deleteText = useUIString("recognition.delete");
  const cancelText = useUIString("recognition.cancel");
  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <div className="flex items-center gap-3 px-3 py-2.5 bg-danger-soft rounded-md">
        <span className="text-[12px] text-ink flex-1">{label}</span>
        <button type="button" disabled={busy} onClick={onConfirm} className="px-3 py-1.5 rounded-[5px] bg-danger text-white text-[11.5px] font-medium disabled:opacity-60">
          {deleteText}
        </button>
        <button type="button" onClick={onCancel} className="text-[11.5px] text-ink-soft">{cancelText}</button>
      </div>
      {/* Errors from the delete itself (as opposed to a validation
          message before it's even attempted) — e.g. a server-side
          conflict. Optional so every other ConfirmRow call site that
          never fails this way doesn't need to change. */}
      {error && <p className="px-3 text-[11px] text-danger">{error}</p>}
    </div>
  );
}
