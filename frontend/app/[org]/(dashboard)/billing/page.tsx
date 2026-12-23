"use client";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { PlanUpgradeGrid } from "@/components/shell/plan-upgrade-cards";
import { planLabel } from "@/lib/org-display";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/**
 * Org Admin's "Billing/Plan" heading itself — just plan status + a
 * "Change plan" section (reachable any time, not just once a trial has
 * expired — see components/shell/trial-ended-page.tsx's own docstring
 * on why that's a separate, forced screen for the suspended case
 * specifically). The actual payment history lives one level down, in
 * the two sub-pages this item expands into (see
 * components/shell/sidebar.tsx's BILLING_SUBMENU): ./org/page.tsx (the
 * org's own subscription payments) and ./course/page.tsx (every paid
 * course enrolment across the org) — this page used to show the org
 * payment history inline too, but that's been split out so clicking
 * "Billing/Plan" itself shows only the plan.
 */
export default function BillingPage() {
  const pageTitle = useUIString("nav.billing");
  const pageDescription = useUIString("page.billing_description");
  const qc = useQueryClient();
  const { data: org } = useMyOrg();
  const [justUpgraded, setJustUpgraded] = useState(false);
  const [changingPlan, setChangingPlan] = useState(false);

  // Deep-link support — a plan-limit prompt elsewhere in the app sends
  // the Org Admin to /{org}/billing#upgrade and expects the "Change
  // plan" section already open, not one more click away.
  useEffect(() => {
    if (window.location.hash === "#upgrade") setChangingPlan(true);
  }, []);

  const onPaid = async () => {
    await qc.invalidateQueries({ queryKey: ["orgs", "me"] });
    await qc.invalidateQueries({ queryKey: ["me"] });
    await qc.invalidateQueries({ queryKey: ["billing", "payments"] });
    setJustUpgraded(true);
    setChangingPlan(false);
  };

  return (
    <div className="max-w-[960px] overflow-auto p-5 md:p-8">
      <div className="mb-1 flex items-center gap-2">
        <CreditCard size={18} className="text-ink-faint" />
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
      </div>
      <p className="mb-6 text-[13px] text-ink-faint">{pageDescription}</p>

      {/* id="upgrade" so other pages (e.g. a plan-limit error) can
       * deep-link straight here. */}
      <div id="upgrade" className="rounded-[10px] border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Current plan</div>
            <div className="mt-0.5 font-head text-lg text-ink">
              {org ? planLabel[org.plan] : "…"}
              {org && <span className="ml-2 text-xs font-normal text-ink-faint">{org.user_count}/{org.user_limit} users · {org.course_limit == null ? "unlimited courses" : `up to ${org.course_limit} courses`}</span>}
            </div>
          </div>
          {!changingPlan && (
            <Button variant="secondary" onClick={() => { setChangingPlan(true); setJustUpgraded(false); }}>
              Change plan
            </Button>
          )}
        </div>

        {justUpgraded && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-xs text-success">
            <Check className="h-3.5 w-3.5 shrink-0" /> Plan updated — your new limits apply immediately.
          </div>
        )}

        {changingPlan && (
          <div className="mt-5">
            <PlanUpgradeGrid currentPlan={org?.plan} onPaid={onPaid} />
            <Button variant="ghost" className="mt-3" onClick={() => setChangingPlan(false)}>Cancel</Button>
          </div>
        )}
      </div>
    </div>
  );
}
