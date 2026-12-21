"use client";
import { useEffect, useState } from "react";

/** Shared `beforeinstallprompt` capture + standalone-mode detection —
 * used by the learner-home install banner and the /install page.
 * Chrome/Edge (desktop and Android) fire this event on any installable
 * page and let the page defer/trigger the native install dialog itself;
 * Safari/iOS never fires it at all (there's no programmatic install
 * there), so `canInstall` just stays false and callers fall back to
 * their own manual instructions.
 *
 * Note: `beforeinstallprompt` only fires on a secure context (HTTPS, or
 * `localhost` specifically) — a plain `http://<lan-ip>` origin used
 * while testing on a phone over Wi-Fi does NOT qualify, so `canInstall`
 * will never go true there even in Chrome. That's a browser requirement,
 * not a bug in this hook.
 */
export function usePwaInstall() {
  const [promptEvent, setPromptEvent] = useState<any>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true
    );

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  const install = async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!promptEvent) return "unavailable";
    promptEvent.prompt();
    const choice = await promptEvent.userChoice; // resolves once the user accepts/dismisses the native dialog
    setPromptEvent(null);
    return choice.outcome;
  };

  return { canInstall: !!promptEvent, standalone, install };
}
