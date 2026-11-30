"use client";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToasts } from "@/lib/hooks/use-toasts";
import { dismissToast } from "@/lib/toast-store";

const STYLES: Record<string, { border: string; bg: string; text: string; Icon: typeof AlertCircle }> = {
  error: { border: "border-danger/30", bg: "bg-danger/5", text: "text-danger", Icon: AlertCircle },
  success: { border: "border-success/30", bg: "bg-success/5", text: "text-success", Icon: CheckCircle2 },
  info: { border: "border-line", bg: "bg-surface", text: "text-ink", Icon: Info },
};

/**
 * Always-on, every-role toast stack — unlike DebugBar (which only shows
 * while Platform Settings ▸ Debug mode is on, for developers to see
 * every failed request's raw detail), this is what a normal user sees
 * when something they just did fails or isn't allowed: a capability
 * they don't have, a required field left blank, a network error. Fed by
 * lib/toast-store.ts, pushed to from app/providers.tsx's global
 * MutationCache onError (covers nearly every "Create"/"Save"/"Delete"
 * button in the app without each one needing its own error UI) and from
 * individual components for client-side validation (e.g. "Enter a team
 * name" before even calling the API).
 *
 * Mounted once in the root layout, fixed to the bottom-right so it never
 * covers the sidebar/top nav; stacks newest-on-top, auto-dismisses (see
 * AUTO_DISMISS_MS in the store), and is still manually dismissible.
 */
export function Toaster() {
  const toasts = useToasts();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col-reverse gap-2">
      {toasts.map((t) => {
        const style = STYLES[t.level] ?? STYLES.info;
        const Icon = style.Icon;
        return (
          <div
            key={t.id}
            role="alert"
            className={`pointer-events-auto flex items-start gap-2 rounded-lg border ${style.border} ${style.bg} px-3.5 py-3 shadow-lg backdrop-blur-sm`}
          >
            <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${style.text}`} />
            <span className="flex-1 text-[13px] leading-snug text-ink">{t.message}</span>
            <button onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="shrink-0 text-ink-faint hover:text-ink">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
