"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePwaInstall } from "@/lib/hooks/use-pwa-install";
import { toastSuccess } from "@/lib/toast";
import { useUIString } from "@/lib/hooks/use-ui-strings";

const DISMISSED_KEY = "pwa-install-banner-dismissed-at";
const DISMISS_SNOOZE_DAYS = 14;

/** The bottom-of-page "Get RioLMS on your phone" section on the
 * learner home (see app/[org]/(learner)/learn/page.tsx) — only
 * Chrome/Edge (desktop and Android) fire `beforeinstallprompt` and let
 * a page trigger the native install dialog, so this only ever renders
 * there; Safari/iOS and anything else just never shows it (no banner
 * promising something that can't actually be triggered by this page).
 *
 * `beforeinstallprompt` also only fires on a secure context — plain
 * `http://<lan-ip>` while testing on a phone over Wi-Fi doesn't
 * qualify, only HTTPS or `localhost` do.
 */
export function InstallAppBanner() {
  const { canInstall, standalone, install } = usePwaInstall();
  // Starts true (hidden) until the one-time localStorage check below
  // runs, so there's no flash of the banner before it's known to still
  // be within its snooze window.
  const [dismissed, setDismissed] = useState(true);

  const title = useUIString("learner_home.install_banner_title");
  const subtitle = useUIString("learner_home.install_banner_subtitle");
  const buttonLabel = useUIString("learner_home.install_banner_button");
  const successToast = useUIString("learner_home.install_success_toast");

  useEffect(() => {
    const dismissedAt = Number(localStorage.getItem(DISMISSED_KEY) ?? 0);
    const snoozedUntil = dismissedAt + DISMISS_SNOOZE_DAYS * 24 * 60 * 60 * 1000;
    setDismissed(Date.now() < snoozedUntil);
  }, []);

  if (standalone || !canInstall || dismissed) return null;

  const handleInstall = async () => {
    const outcome = await install();
    if (outcome === "accepted") toastSuccess(successToast);
  };

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setDismissed(true);
  };

  return (
    <div className="relative mt-6 flex flex-col gap-3 rounded-xl border border-amber bg-amber-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <button
        onClick={dismiss}
        className="absolute right-3 top-3 text-ink-faint hover:text-ink-soft sm:static sm:order-3"
        title="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="pr-6 sm:pr-0">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-[12.5px] text-ink-soft">{subtitle}</p>
      </div>
      <Button
        onClick={handleInstall}
        className="w-full flex-shrink-0 rounded-full bg-amber px-6 text-white hover:opacity-90 sm:order-2 sm:w-auto"
      >
        <Download className="h-4 w-4" /> {buttonLabel}
      </Button>
    </div>
  );
}
