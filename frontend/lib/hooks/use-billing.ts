"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { CheckoutOut, CourseEnrolmentPaymentAdmin, CourseEnrolmentPaymentStatus, CouponValidateOut, OrgPayment, OrgPlan, Pricing, VerifyPaymentOut } from "@/lib/types";

/** Public, unauthenticated — the trial-ended upgrade screen needs this
 * before a suspended org's token is good for much else (see
 * billing.py's get_pricing). */
export function usePricing() {
  return useQuery({ queryKey: ["billing", "pricing"], queryFn: () => api.get<Pricing>("/api/v1/billing/pricing") });
}

export function useCheckout() {
  return useMutation({
    mutationFn: ({ plan, coupon_code }: { plan: OrgPlan; coupon_code?: string }) =>
      api.post<CheckoutOut>("/api/v1/billing/checkout", { plan, coupon_code }),
  });
}

/** Live "Apply coupon" feedback on the upgrade screen, before
 * committing to checkout — never mints an order. */
export function useValidateOrgCoupon() {
  return useMutation({
    mutationFn: ({ plan, coupon_code }: { plan: OrgPlan; coupon_code: string }) =>
      api.post<CouponValidateOut>("/api/v1/billing/coupons/validate", { plan, coupon_code }),
  });
}

export function useVerifyPayment() {
  return useMutation({
    mutationFn: (body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
      api.post<VerifyPaymentOut>("/api/v1/billing/verify", body),
  });
}

/** The Org Admin's own Billing page — every subscription checkout
 * attempt this org has made (created/paid/failed), newest first. */
export function useMyOrgPayments() {
  return useQuery({ queryKey: ["billing", "payments"], queryFn: () => api.get<OrgPayment[]>("/api/v1/billing/payments") });
}

/** Downloads the PDF invoice for one of this org's own paid
 * subscription payments — see api-client.ts's download() for why this
 * can't just be an <a href>. */
export function downloadMyOrgPaymentInvoice(paymentId: string) {
  return api.download(`/api/v1/billing/payments/${paymentId}/invoice`, `invoice-${paymentId.slice(0, 8)}.pdf`);
}

/** The Org Admin's "Course Billing" page — every paid-enrolment
 * checkout attempt across every user/course in their org, newest
 * first. Optional filters are sent as query params; omitted ones are
 * left out of the URL entirely rather than sent empty. */
export function useCourseEnrolPayments(filters?: { status?: CourseEnrolmentPaymentStatus; date_from?: string; date_to?: string }) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.date_from) params.set("date_from", filters.date_from);
  if (filters?.date_to) params.set("date_to", filters.date_to);
  const qs = params.toString();
  return useQuery({
    queryKey: ["billing", "course-payments", filters ?? {}],
    queryFn: () => api.get<CourseEnrolmentPaymentAdmin[]>(`/api/v1/courses/enrol-payments${qs ? `?${qs}` : ""}`),
  });
}
