"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Rocket, Check } from "lucide-react";
import { useLogout } from "@/lib/hooks/use-auth";
import { usePricing } from "@/lib/hooks/use-billing";
import { PlanUpgradeGrid } from "@/components/shell/plan-upgrade-cards";

/** Shown instead of the real dashboard once a self-registered org's
 * 15-day free trial has run out (see AuthGuard's trialEnded check) — the
 * only non-Super-Admin screen a trial_expired org can reach, since
 * deps.get_current_user_allow_trial_suspended still blocks every other
 * endpoint. Pay here (Razorpay Checkout) and the org is ACTIVE again
 * immediately; a Super Admin can also activate it manually from the
 * Pilots tab without any of this. The Billing page's own "Change plan"
 * section (components/shell/plan-upgrade-cards.tsx's PlanUpgradeGrid)
 * is the same upgrade flow, reachable any time — not just once
 * suspended — so an org can upgrade proactively before ever landing
 * here. */
export function TrialEndedPage() {
  const logout = useLogout();
  const qc = useQueryClient();
  const { data: pricing } = usePricing();
  const [activated, setActivated] = useState(false);

  if (activated) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
          <Check className="h-6 w-6 text-primary" />
        </div>
        <h1 className="font-head text-xl text-ink">You&apos;re all set</h1>
        <p className="max-w-[420px] text-sm text-ink-faint">Your organization is active again. Reloading…</p>
        {/* onSuccess already invalidated ["me"], so a full reload isn't
            strictly required — but it's the simplest way back into the
            normal shell from a screen that replaced it entirely. */}
        <script dangerouslySetInnerHTML={{ __html: "setTimeout(() => window.location.reload(), 1200);" }} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-paper px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-soft">
        <Rocket className="h-6 w-6 text-amber" />
      </div>
      <div>
        <h1 className="font-head text-xl text-ink">Your free trial has ended</h1>
        <p className="mx-auto mt-2 max-w-[460px] text-sm text-ink-faint">
          Your {pricing?.trial_days ?? 15}-day trial of Riosmart LMS is over. Pick a plan below to keep everything —
          your courses, users, and data are all exactly as you left them.
        </p>
      </div>

      <div className="w-full max-w-[720px]">
        <PlanUpgradeGrid onPaid={async () => { setActivated(true); await qc.invalidateQueries({ queryKey: ["me"] }); }} />
      </div>

      <button onClick={logout} className="mt-2 text-xs font-medium text-primary">
        Log out
      </button>
    </div>
  );
}
