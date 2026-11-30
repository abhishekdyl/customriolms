import { ApiError } from "@/lib/api-client";
import { pushToast } from "@/lib/toast-store";

/** Turns a caught mutation error into a short, user-facing string — the
 * backend's own message when it's one meant to be read (a 403's "You
 * don't have the 'X' permission", a validation 422's "name: Field
 * required", a plain 400 like "Team not found"), otherwise a generic
 * fallback. Same rule every inline-error block in this app already
 * applied ad hoc (see teams/page.tsx's old errorText helper) — centralized
 * here so every caller, including the global MutationCache hook in
 * app/providers.tsx, gets the same behavior. */
export function friendlyError(e: unknown, fallback = "Something went wrong — try again."): string {
  if (e instanceof ApiError && typeof e.message === "string" && e.message.trim() && !e.message.startsWith("[")) {
    return e.message;
  }
  return fallback;
}

export function toastError(e: unknown, fallback?: string): void {
  pushToast("error", friendlyError(e, fallback));
}

export function toastErrorMessage(message: string): void {
  pushToast("error", message);
}

export function toastSuccess(message: string): void {
  pushToast("success", message);
}
