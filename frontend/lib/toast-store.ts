/**
 * A tiny module-level store for user-facing toasts — same pub/sub shape
 * as lib/debug-store.ts, so it can be pushed to from places that aren't
 * components (api-client.ts's global 403/network handling, TanStack
 * Query's MutationCache onError) and still render through
 * useSyncExternalStore without pulling in a toast library.
 *
 * Unlike the debug bar (which only shows while Platform Settings ▸
 * Debug mode is on, for developers), these are ALWAYS visible to every
 * role — a normal user clicking "Create" with no capability, or
 * submitting a form the backend rejects, needs to see SOMETHING
 * happened, not silence. See components/shell/toaster.tsx.
 */
export type ToastLevel = "error" | "success" | "info";

export type Toast = {
  id: string;
  level: ToastLevel;
  message: string;
};

const MAX_TOASTS = 4;
const AUTO_DISMISS_MS = 5000;

let toasts: Toast[] = [];
const listeners = new Set<() => void>();
let counter = 0;

function notify() {
  for (const l of listeners) l();
}

export function pushToast(level: ToastLevel, message: string): string {
  const id = `t${++counter}`;
  toasts = [...toasts, { id, level, message }].slice(-MAX_TOASTS);
  notify();
  if (typeof window !== "undefined") {
    window.setTimeout(() => dismissToast(id), AUTO_DISMISS_MS);
  }
  return id;
}

export function dismissToast(id: string) {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  notify();
}

export function getToasts(): Toast[] {
  return toasts;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
