"use client";
import { useState } from "react";
import { useValidateOrgCoupon, useCheckout, useVerifyPayment, usePricing } from "@/lib/hooks/use-billing";
import { useRazorpayScript } from "@/lib/hooks/use-razorpay-script";
import { planLabel as PLAN_LABEL } from "@/lib/org-display";
import type { OrgPlan, PlanPrice } from "@/lib/types";

function formatRupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

/**
 * One plan's own card — pricing, an optional "Apply coupon" field, and
 * an "Upgrade now"/Razorpay Checkout button. Shared by TrialEndedPage
 * (the forced, full-screen upgrade a trial-expired org is shown) and the
 * Billing page's own "Change plan" section (an org on any status can
 * open this any time, not just once suspended) — the checkout mechanics
 * are identical either way; only what happens around the card (and
 * whether a plan is "current") differs by caller.
 */
export function PlanCard({
  plan: p, razorpayReady, onPaid, verify, isCurrent = false,
}: {
  plan: PlanPrice;
  razorpayReady: boolean;
  onPaid: () => void | Promise<void>;
  verify: ReturnType<typeof useVerifyPayment>;
  isCurrent?: boolean;
}) {
  const checkout = useCheckout();
  const validateCoupon = useValidateOrgCoupon();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState<number | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setCouponMessage(null);
    try {
      const result = await validateCoupon.mutateAsync({ plan: p.plan, coupon_code: couponCode.trim() });
      if (result.valid) {
        setCouponDiscount(result.discount_amount);
        setCouponMessage(`Coupon applied — you save ${formatRupees(result.discount_amount)}`);
      } else {
        setCouponDiscount(null);
        setCouponMessage(result.message ?? "This coupon code isn't valid.");
      }
    } catch {
      setCouponDiscount(null);
      setCouponMessage("Couldn't check that coupon right now. Try again.");
    }
  }

  async function pay() {
    setError(null);
    setPaying(true);
    try {
      const order = await checkout.mutateAsync({ plan: p.plan, coupon_code: couponDiscount != null ? couponCode.trim() : undefined });
      if (order.activated) {
        // A 100%-off coupon (or any other way the total came to 0) —
        // the backend already activated the plan outright, no Razorpay
        // order was ever minted, so there's nothing to open a Checkout
        // widget for. See CheckoutOut's own docstring.
        await onPaid();
        setPaying(false);
        return;
      }
      const rzp = new (window as any).Razorpay({
        key: order.razorpay_key_id,
        order_id: order.razorpay_order_id,
        amount: order.amount,
        currency: order.currency,
        name: "Riosmart LMS",
        description: `${PLAN_LABEL[p.plan]} plan — monthly`,
        theme: { color: "#4f46e5" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await verify.mutateAsync(response);
            await onPaid();
          } catch {
            setError("Payment went through, but we couldn't confirm it automatically. Contact support with your payment ID.");
          } finally {
            setPaying(false);
          }
        },
        modal: { ondismiss: () => setPaying(false) },
      });
      rzp.on("payment.failed", () => {
        setError("Payment failed or was cancelled. You can try again.");
        setPaying(false);
      });
      rzp.open();
    } catch {
      setError("Couldn't start checkout. Try again in a moment.");
      setPaying(false);
    }
  }

  return (
    <div className={`flex flex-col gap-3 rounded-xl border p-5 text-left ${isCurrent ? "border-primary bg-primary-soft/40" : "border-line bg-paper-raised"}`}>
      <div className="flex items-center justify-between">
        <div className="font-head text-sm text-ink">{PLAN_LABEL[p.plan]}</div>
        {isCurrent && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-white">Current plan</span>}
      </div>
      <div className="font-head text-2xl text-ink">
        {formatRupees(couponDiscount != null ? p.total_amount - couponDiscount : p.total_amount)}
        <span className="text-xs font-normal text-ink-faint"> /month</span>
      </div>
      {(p.gst_amount > 0 || p.gateway_fee_amount > 0) && (
        <div className="text-[11px] text-ink-faint">
          {formatRupees(p.monthly_price)} plan
          {p.gst_amount > 0 && ` + ${formatRupees(p.gst_amount)} GST`}
          {p.gateway_fee_amount > 0 && ` + ${formatRupees(p.gateway_fee_amount)} gateway fee`}
        </div>
      )}
      <div className="text-xs text-ink-faint">Up to {p.user_limit} users</div>
      <div className="text-xs text-ink-faint">{p.course_limit == null ? "Unlimited courses" : `Up to ${p.course_limit} course${p.course_limit === 1 ? "" : "s"}`}</div>

      {!isCurrent && (
        <>
          <div className="mt-1 flex gap-1.5">
            <input
              type="text" value={couponCode}
              onChange={(e) => { setCouponCode(e.target.value); setCouponDiscount(null); setCouponMessage(null); }}
              placeholder="Coupon code (optional)"
              className="w-0 flex-1 rounded-md border border-line px-2 py-1.5 text-[11.5px]"
            />
            <button
              type="button" disabled={!couponCode.trim() || validateCoupon.isPending}
              onClick={applyCoupon}
              className="shrink-0 rounded-md border border-line px-2 py-1.5 text-[11px] font-medium text-ink disabled:opacity-60"
            >
              {validateCoupon.isPending ? "Checking…" : "Apply"}
            </button>
          </div>
          {couponMessage && (
            <p className={`text-[11px] ${couponDiscount != null ? "text-success" : "text-danger"}`}>{couponMessage}</p>
          )}

          <button
            onClick={pay}
            disabled={!razorpayReady || paying}
            className="mt-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
          >
            {paying ? "Opening checkout…" : "Upgrade now"}
          </button>
          {error && <p className="text-xs text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

/**
 * Every self-checkout-sellable plan as a grid of PlanCards, with the
 * org's own current plan (if any) highlighted and non-actionable.
 * Handles its own loading/empty states so a caller just drops this in.
 */
export function PlanUpgradeGrid({ currentPlan, onPaid }: { currentPlan?: OrgPlan; onPaid: () => void | Promise<void> }) {
  const { data: pricing, isLoading } = usePricing();
  const verify = useVerifyPayment();
  const razorpayReady = useRazorpayScript();

  if (isLoading) return <p className="text-sm text-ink-faint">Loading plans…</p>;
  if (!pricing || pricing.plans.length === 0) {
    return (
      <p className="max-w-[420px] text-sm text-ink-faint">
        Online checkout isn&apos;t available right now. Contact your Riosmart representative to upgrade.
      </p>
    );
  }
  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
      {pricing.plans.map((p) => (
        <PlanCard key={p.plan} plan={p} razorpayReady={razorpayReady} onPaid={onPaid} verify={verify} isCurrent={currentPlan === p.plan} />
      ))}
    </div>
  );
}
