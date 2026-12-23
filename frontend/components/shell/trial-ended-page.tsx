"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Rocket, Check } from "lucide-react";
import { useLogout } from "@/lib/hooks/use-auth";
import { usePricing, useCheckout, useValidateOrgCoupon, useVerifyPayment } from "@/lib/hooks/use-billing";
import { useRazorpayScript } from "@/lib/hooks/use-razorpay-script";
import { planLabel as PLAN_LABEL } from "@/lib/org-display";
import type { PlanPrice } from "@/lib/types";

function formatRupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

/** Shown instead of the real dashboard once a self-registered org's
 * 15-day free trial has run out (see AuthGuard's trialEnded check) — the
 * only non-Super-Admin screen a trial_expired org can reach, since
 * deps.get_current_user_allow_trial_suspended still blocks every other
 * endpoint. Pay here (Razorpay Checkout) and the org is ACTIVE again
 * immediately; a Super Admin can also activate it manually from the
 * Pilots tab without any of this. */
export function TrialEndedPage() {
  const logout = useLogout();
  const qc = useQueryClient();
  const { data: pricing, isLoading } = usePricing();
  const verify = useVerifyPayment();
  const razorpayReady = useRazorpayScript();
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

      {isLoading && <p className="text-sm text-ink-faint">Loading plans…</p>}

      {!isLoading && (!pricing || pricing.plans.length === 0) && (
        <p className="max-w-[420px] text-sm text-ink-faint">
          Online checkout isn&apos;t available right now. Contact your Riosmart representative to upgrade.
        </p>
      )}

      {!!pricing && pricing.plans.length > 0 && (
        <div className="grid w-full max-w-[720px] grid-cols-1 gap-4 sm:grid-cols-3">
          {pricing.plans.map((p) => (
            <PlanCard
              key={p.plan} plan={p} razorpayReady={razorpayReady}
              onPaid={async () => { setActivated(true); await qc.invalidateQueries({ queryKey: ["me"] }); }}
              verify={verify}
            />
          ))}
        </div>
      )}

      <button onClick={logout} className="mt-2 text-xs font-medium text-primary">
        Log out
      </button>
    </div>
  );
}

function PlanCard({
  plan: p, razorpayReady, onPaid, verify,
}: {
  plan: PlanPrice;
  razorpayReady: boolean;
  onPaid: () => void | Promise<void>;
  verify: ReturnType<typeof useVerifyPayment>;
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
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper-raised p-5 text-left">
      <div className="font-head text-sm text-ink">{PLAN_LABEL[p.plan]}</div>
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
    </div>
  );
}
