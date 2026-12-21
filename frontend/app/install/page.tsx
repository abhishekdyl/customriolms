"use client";
import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, CheckCircle2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

// The "Install app" QR on org-admin's Users & Access page (see
// app/[org]/(dashboard)/users/page.tsx's installUrl) opens this —
// deliberately NOT org-scoped: installing the PWA itself is the same
// one app for everyone (one global manifest, see app/manifest.ts), so
// there's nothing org-specific to show here. Whoever opens it still
// signs in with their own org's credentials once the app is installed.
//
// Three outcomes depending on the device/browser that opens this page:
//   - Already running as the installed app (standalone display mode) —
//     nothing to do, just confirm it.
//   - Chrome/Edge (desktop or Android) — these fire `beforeinstallprompt`
//     and let a page trigger the native install dialog itself.
//   - Safari/iOS (and any other browser that never fires that event) —
//     there's no programmatic install at all there, only the Share-sheet's
//     own "Add to Home Screen", so we show those steps by hand instead.
export default function InstallPage() {
  const [promptEvent, setPromptEvent] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true
    );
    setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  const install = async () => {
    if (!promptEvent) return;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    if (choice.outcome === "accepted") setInstalled(true);
  };

  // Set NEXT_PUBLIC_APK_DOWNLOAD_URL once the app is live on a public
  // domain and an APK has actually been built for it (e.g. via
  // PWABuilder/Bubblewrap against that domain's manifest) — empty for
  // now, so the section below shows as "coming soon" rather than a
  // dead/broken download link.
  const apkUrl = process.env.NEXT_PUBLIC_APK_DOWNLOAD_URL || "";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-paper p-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft">
        <Smartphone className="h-6 w-6 text-primary" />
      </div>

      <div>
        <h1 className="font-head text-xl text-ink">Get the Riosmart LMS app</h1>
        <p className="mt-1.5 max-w-sm text-sm text-ink-soft">
          Install it once and open it straight from your home screen — faster, and works even with a patchy connection.
        </p>
      </div>

      {standalone || installed ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-6 py-8">
          <CheckCircle2 className="h-8 w-8 text-success" />
          <p className="text-sm font-medium text-ink">You're all set — the app is installed.</p>
        </div>
      ) : promptEvent ? (
        <Button size="lg" onClick={install} className="w-full max-w-xs">
          <Download className="h-4 w-4" /> Install app
        </Button>
      ) : isIOS ? (
        <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-5 text-left">
          <p className="mb-3 text-sm font-medium text-ink">On iPhone/iPad, Safari installs apps a little differently:</p>
          <ol className="flex flex-col gap-3 text-sm text-ink-soft">
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary">1</span>
              Tap the <Share className="inline h-3.5 w-3.5 text-ink-faint" /> Share button in Safari's toolbar
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary">2</span>
              Scroll down and tap <SquarePlus className="inline h-3.5 w-3.5 text-ink-faint" /> "Add to Home Screen"
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary">3</span>
              Tap "Add" — Riosmart LMS appears on your home screen like any other app
            </li>
          </ol>
          <p className="mt-3 text-[11.5px] text-ink-faint">Must be open in Safari itself, not an in-app browser (e.g. from WhatsApp/Instagram).</p>
        </div>
      ) : (
        <div className="max-w-sm rounded-xl border border-line bg-surface px-6 py-5 text-sm text-ink-soft">
          Open this page in Chrome or Edge for a one-tap install, or use your browser's own "Add to Home Screen" /
          "Install app" menu option.
        </div>
      )}

      <div className="mt-2 w-full max-w-sm border-t border-line-soft pt-5">
        <p className="mb-2 text-[11.5px] font-medium uppercase tracking-wide text-ink-faint">Android (APK)</p>
        {apkUrl ? (
          <Button asChild variant="secondary" className="w-full">
            <a href={apkUrl} download>
              <Download className="h-4 w-4" /> Download APK
            </a>
          </Button>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-dashed border-line bg-paper px-3.5 py-2.5 text-[12.5px] text-ink-faint">
            <span>Direct APK download</span>
            <span className="rounded-full bg-line-soft px-2 py-0.5 text-[10.5px] font-medium text-ink-soft">Coming soon</span>
          </div>
        )}
      </div>
    </div>
  );
}
