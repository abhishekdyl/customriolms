"use client";
import { useState } from "react";
import { Download, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LearnerPage } from "@/components/learner/shell";
import { useMyCourseEnrolPayments, downloadMyCourseEnrolPaymentInvoice } from "@/lib/hooks/use-enrolment";
import { paymentStatusStyle, formatRupees, formatDate } from "@/lib/org-display";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

// Maps lib/org-display.ts's own OrgPaymentStatus values to this
// registry's translatable keys — payment_status.* in
// app/core/ui_strings.py / lib/ui-strings.ts.
const PAYMENT_STATUS_KEYS: Record<string, string> = {
  created: "payment_status.pending",
  paid: "payment_status.paid",
  failed: "payment_status.failed",
};

/**
 * A learner's own "Payments" page — every paid-enrolment checkout
 * they've made, across any course, newest first, with a downloadable
 * PDF invoice for anything Razorpay has actually confirmed. Separate
 * from the Org Admin's Billing page (app/[org]/(dashboard)/billing) —
 * that one is the org's own subscription history with Riosmart, this
 * one is a learner's own course purchases.
 */
export default function LearnerPaymentsPage() {
  const { data: payments, isLoading, isError } = useMyCourseEnrolPayments();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const { data: resolvedStrings } = useResolvedUIStrings();
  const str = (key: string, vars?: Record<string, string>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
    return s;
  };
  const pageTitle = useUIString("learner_payments.page_title");

  const download = async (id: string) => {
    setDownloadError(null);
    setDownloadingId(id);
    try {
      await downloadMyCourseEnrolPaymentInvoice(id);
    } catch {
      setDownloadError(str("learner_payments.download_error"));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <LearnerPage title={pageTitle}>
      <p className="mb-5 text-[12.5px] text-ink-faint">{str("learner_payments.description")}</p>

      {isLoading && <p className="text-sm text-ink-faint">{str("common.loading")}</p>}
      {isError && <p className="text-sm text-danger">{str("learner_payments.load_error")}</p>}
      {downloadError && <p className="mb-3 text-sm text-danger">{downloadError}</p>}

      {payments && payments.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-8 text-center">
          <Receipt size={22} className="text-ink-faint" />
          <p className="text-sm text-ink-faint">{str("learner_payments.empty")}</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {payments?.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-medium text-ink">{p.course_title}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${paymentStatusStyle[p.status]}`}>
                  {str(PAYMENT_STATUS_KEYS[p.status])}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] text-ink-faint">
                {formatRupees(p.amount)}
                {p.discount_amount > 0 && ` (coupon saved ${formatRupees(p.discount_amount)})`}
                {" · "}{formatDate(p.created_at)}
                {p.paid_at ? ` · ${str("learner_payments.paid_suffix", { date: formatDate(p.paid_at) })}` : ""}
              </div>
            </div>
            {p.status === "paid" && (
              <Button variant="secondary" size="sm" disabled={downloadingId === p.id} onClick={() => download(p.id)}>
                <Download size={13} className="mr-1.5" />
                {downloadingId === p.id ? str("learner_payments.downloading") : str("learner_payments.invoice")}
              </Button>
            )}
          </div>
        ))}
      </div>
    </LearnerPage>
  );
}
