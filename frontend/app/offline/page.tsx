"use client";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

// The service worker's last-resort fallback (see public/sw.js) for a
// navigation request that fails with no cached copy of that exact page
// available — i.e. genuinely offline and visiting somewhere not yet
// cached this session, not just a slow network.
export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper p-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-line-soft">
        <WifiOff className="h-6 w-6 text-ink-faint" />
      </div>
      <div>
        <h1 className="font-head text-lg text-ink">You're offline</h1>
        <p className="mt-1 max-w-sm text-sm text-ink-soft">
          This page hasn't been loaded before, so it can't be shown without an internet connection.
          Reconnect and try again.
        </p>
      </div>
      <Button size="sm" onClick={() => window.location.reload()}>
        Retry
      </Button>
    </div>
  );
}
