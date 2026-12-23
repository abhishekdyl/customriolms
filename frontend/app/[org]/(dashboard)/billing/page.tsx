"use client";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, CreditCard, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyOrgPayments, downloadMyOrgPaymentInvoice } from "@/lib/hooks/use-billing";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { PlanUpgradeGrid } from "@/components/shell/plan-upgrade-cards";
import { planLabel, paymentStatusLabel, paymentStatusStyle, formatRupees, formatDate } from "@/lib/org-display";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/**
 * Org Admin's own Billing page — plan status + a "Change plan" section
 * (reachable any time, not just once a trial has expired — see
 * components/shell/trial-ended-page.tsx's own docstring on why that's a
 * separate, forced screen for the suspended case specifically), plus
 * their org's subscription payment history, newest first, with a
 * downloadable PDF invoice for anything Razorpay has actually
 * confirmed. Exact mirror of the Super Admin's org-detail drawer
 * Billing tab (components/shell/org-detail-drawer.tsx) for the history
 * part, just scoped to "my own org" via GET /billing/payments instead
 * of taking an org_id. Course-payment collections (money from
 * learners) are a separate concern, not shown here.
 */
export default function BillingPage() {
  const pageTitle = useUIString("nav.billing");
  const pageDescription = useUIString("page.billing_description");
  const qc = useQueryClient();
  const { data: org } = useMyOrg();
  const { data: payments, isLoading, isError } = useMyOrgPayments();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [justUpgraded, setJustUpgraded] = useState(false);
  const [changingPlan, setChangingPlan] = useState(false);

  // Deep-link support — a plan-limit prompt elsewhere in the app sends
  // the Org Admin to /{org}/billing#upgrade and expects the "Change
  // plan" section already open, not one more click away.
  useEffect(() => {
    if (window.location.hash === "#upgrade") setChangingPlan(true);
  }, []);

  const download = async (id: string) => {
    setDownloadError(null);
    setDownloadingId(id);
    try {
      await downloadMyOrgPaymentInvoice(id);
    } catch {
      setDownloadError("Couldn't download that invoice. Try again in a moment.");
    } finally {
      setDownloadingId(null);
    }
  };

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

      {/* Current plan + change-plan section — id="upgrade" so other
       * pages (e.g. a plan-limit error) can deep-link straight here. */}
      <div id="upgrade" className="mb-8 rounded-[10px] border border-line bg-surface p-5">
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

      <h2 className="mb-3 font-head text-sm text-ink">Payment history</h2>

      {isLoading && <p className="text-sm text-ink-faint">Loading…</p>}
      {isError && <p className="text-sm text-danger">Couldn&apos;t load your billing history.</p>}
      {downloadError && <p className="mb-3 text-sm text-danger">{downloadError}</p>}

      {payments && payments.length === 0 && (
        <p className="rounded-[10px] border border-line bg-surface p-5 text-sm text-ink-faint">
          No invoices yet — your organization is either still on its free trial, or its plan was activated manually
          by Riosmart, with no Razorpay charge.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {payments?.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 rounded-[10px] border border-line bg-surface p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-medium text-ink">{planLabel[p.plan]} plan — {formatRupees(p.amount)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${paymentStatusStyle[p.status]}`}>
                  {paymentStatusLabel[p.status]}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] text-ink-faint">
                {p.razorpay_order_id ? `Order ${p.razorpay_order_id} · ` : "Free (100% coupon) · "}
                Created {formatDate(p.created_at)}
                {p.paid_at ? ` · Paid ${formatDate(p.paid_at)}` : ""}
              </div>
              {(p.gst_amount > 0 || p.gateway_fee_amount > 0 || p.discount_amount > 0) && (
                <div className="mt-0.5 text-[11.5px] text-ink-faint">
                  {formatRupees(p.base_amount)} plan
                  {p.discount_amount > 0 && ` − ${formatRupees(p.discount_amount)} coupon`}
                  {p.gst_amount > 0 && ` + ${formatRupees(p.gst_amount)} GST`}
                  {p.gateway_fee_amount > 0 && ` + ${formatRupees(p.gateway_fee_amount)} gateway fee`}
                </div>
              )}
            </div>
            {p.status === "paid" && (
              <Button variant="secondary" size="sm" disabled={downloadingId === p.id} onClick={() => download(p.id)}>
                <Download size={13} className="mr-1.5" />
                {downloadingId === p.id ? "Downloading…" : "Invoice"}
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
