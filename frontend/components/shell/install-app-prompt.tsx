"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const DISMISSED_KEY = "pwa-install-dismissed-at";
const DISMISS_SNOOZE_DAYS = 14;

// Chrome/Edge (desktop and Android) fire `beforeinstallprompt` on any
// installable page and let a site defer/trigger it itself — this is
// that flow. Safari/iOS never fires this event at all (there's no
// programmatic install there, only the Share-sheet's own "Add to Home
// Screen", which isn't something a page can trigger or detect), so on
// iOS this component just never has anything to show — not treated as
// a bug, that's the platform's own install path instead.
export function InstallAppPrompt() {
  const [promptEvent, setPromptEvent] = useState<any>(null);
  const [dismissed, setDismissed] = useState(true); // starts hidden until we've checked localStorage/standalone mode

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true;
    if (isStandalone) return; // already installed/running as an app — nothing to prompt

    const dismissedAt = Number(localStorage.getItem(DISMISSED_KEY) ?? 0);
    const snoozedUntil = dismissedAt + DISMISS_SNOOZE_DAYS * 24 * 60 * 60 * 1000;
    setDismissed(Date.now() < snoozedUntil);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  if (!promptEvent || dismissed) return null;

  const install = async () => {
    promptEvent.prompt();
    await promptEvent.userChoice; // resolves once the user accepts/dismisses the native dialog
    setPromptEvent(null);
  };

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setDismissed(true);
  };

  return (
    <div className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-[calc(100%-2rem)] max-w-sm items-center gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary-soft">
        <Download className="h-4 w-4 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-medium text-ink">Install Riosmart LMS</div>
        <div className="text-[11px] text-ink-faint">Add it to your home screen for quick, app-like access.</div>
      </div>
      <Button size="sm" onClick={install}>Install</Button>
      <button onClick={dismiss} className="flex-shrink-0 text-ink-faint hover:text-ink-soft" title="Dismiss">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
