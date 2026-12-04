"use client";
import { useEffect } from "react";

/**
 * "ChunkLoadError: Loading chunk ... failed" — seen most often on a
 * dynamically-imported bundle (e.g. the landing-page builder's TinyMCE
 * editor, components/landing-page/rich-text-field.tsx) during an active
 * dev session: webpack recompiles and rewrites `.next`'s chunk files
 * while a tab that's been open for a while still holds the OLD chunk
 * manifest in memory, so its next lazy `import()` asks the dev server
 * for a chunk file that no longer exists under that name (404) — not a
 * bug in the component itself, just the page's in-memory module map
 * going stale relative to what's actually on disk now. The same thing
 * can happen in production too, for a tab left open across a deploy
 * that changed the chunk hashes.
 *
 * Next.js doesn't recover from this on its own — it surfaces as the red
 * "Unhandled Runtime Error" overlay and leaves the page stuck. The one
 * real fix is a fresh page load (a plain refresh re-fetches the current
 * chunk manifest), so this catches both the places a chunk-loading
 * failure can surface — a thrown error (`window.onerror`) and a
 * rejected dynamic-import promise (`unhandledrejection`) — and reloads
 * once automatically instead of leaving the admin looking at a stack
 * trace. The sessionStorage flag stops a genuinely broken deploy from
 * reload-looping forever; it clears itself a few seconds after a
 * successful reload so a later, unrelated chunk error can still trigger
 * one more automatic reload rather than being silently swallowed.
 */
const FLAG = "chunk-error-reload-attempted";
const RELOAD_GUARD_MS = 10_000;

function isChunkLoadError(message: unknown): boolean {
  return typeof message === "string" && (message.includes("ChunkLoadError") || message.includes("Loading chunk"));
}

export function ChunkErrorReload() {
  useEffect(() => {
    const reloadOnce = () => {
      if (sessionStorage.getItem(FLAG)) return;
      sessionStorage.setItem(FLAG, "1");
      window.location.reload();
    };

    const onError = (event: ErrorEvent) => {
      if (isChunkLoadError(event.message) || isChunkLoadError(event.error?.message)) reloadOnce();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (isChunkLoadError(reason?.message) || isChunkLoadError(String(reason))) reloadOnce();
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    const clearGuard = window.setTimeout(() => sessionStorage.removeItem(FLAG), RELOAD_GUARD_MS);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.clearTimeout(clearGuard);
    };
  }, []);

  return null;
}
