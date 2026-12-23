"use client";
import { useState } from "react";
import { Download, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyOrgPayments, downloadMyOrgPaymentInvoice } from "@/lib/hooks/use-billing";
import { planLabel, paymentStatusLabel, paymentStatusStyle, formatRupees, formatDate } from "@/lib/org-display";
import { useUIString } from "@/lib/hooks/use-ui-strings";

/**
 * Org Admin's "Org Billing" page — their org's subscription payment
 * history, newest first, with a downloadable PDF invoice for anything
 * Razorpay has actually confirmed. Exact mirror of the Super Admin's
 * org-detail drawer Billing tab (components/shell/org-detail-drawer.tsx)
 * for the history part, just scoped to "my own org" via GET
 * /billing/payments instead of taking an org_id. This used to live
 * combined with the plan/change-plan section on ../page.tsx itself;
 * now split out so the parent "Billing/Plan" heading can show just the
 * plan, and this sub-page is just the payment list (see
 * components/shell/sidebar.tsx's BILLING_SUBMENU). Course-payment
 * collections (money from learners) are a separate concern — see
 * ../course/page.tsx.
 */
export default function OrgBillingPage() {
  const pageTitle = useUIString("nav.billing_org");
  const pageDescription = useUIString("page.billing_org_description");
  const { data: payments, isLoading, isError } = useMyOrgPayments();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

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

  return (
    <div className="max-w-[960px] overflow-auto p-5 md:p-8">
      <div className="mb-1 flex items-center gap-2">
        <CreditCard size={18} className="text-ink-faint" />
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
      </div>
      <p className="mb-6 text-[13px] text-ink-faint">{pageDescription}</p>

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
                Order ID: {p.razorpay_order_id ?? "— (free checkout, 100% coupon)"} ·{" "}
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
