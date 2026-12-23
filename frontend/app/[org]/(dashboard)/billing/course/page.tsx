"use client";
import { useMemo, useState } from "react";
import { CreditCard } from "lucide-react";
import { useCourseEnrolPayments } from "@/lib/hooks/use-billing";
import { paymentStatusLabel, paymentStatusStyle, formatRupees, formatDate } from "@/lib/org-display";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import type { CourseEnrolmentPaymentStatus } from "@/lib/types";

/**
 * Org Admin's "Course Billing" page — every paid-enrolment checkout
 * attempt across every user/course in their org, newest first: who
 * paid, for which course, how much, and which coupon (if any) they
 * used. The course-payment counterpart of the "Org Billing" page
 * (../org/page.tsx, same sidebar group, see
 * components/shell/sidebar.tsx's BILLING_SUBMENU), which is only the
 * org's OWN subscription payments. Strictly Org Admin only — see GET
 * /courses/enrol-payments's own require_role(ORG_ADMIN) gate. No
 * invoice download here (course enrolment payments don't generate a
 * PDF invoice the way org subscription payments do) — just the record
 * of who paid what.
 *
 * Status/date filters go to the backend as query params (see
 * useCourseEnrolPayments). The user-search and course-dropdown filters
 * below are applied client-side on top of that, against the already
 * -fetched list — simpler than a second round-trip, and the course
 * dropdown's own options come from whatever courses actually have a
 * payment in the current result set (there's no separate "all courses"
 * lookup here).
 */
export default function CourseBillingPage() {
  const pageTitle = useUIString("nav.billing_course");
  const pageDescription = useUIString("page.course_billing_description");
  const [statusFilter, setStatusFilter] = useState<CourseEnrolmentPaymentStatus | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("");

  const { data: payments, isLoading, isError } = useCourseEnrolPayments({
    status: statusFilter || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  });

  const courseOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const p of payments ?? []) byId.set(p.course_id, p.course_title);
    return Array.from(byId, ([course_id, course_title]) => ({ course_id, course_title }))
      .sort((a, b) => a.course_title.localeCompare(b.course_title));
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return (payments ?? []).filter((p) => {
      if (courseFilter && p.course_id !== courseFilter) return false;
      if (q && !p.user_name.toLowerCase().includes(q) && !p.user_email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [payments, userQuery, courseFilter]);

  return (
    <div className="max-w-[1100px] overflow-auto p-5 md:p-8">
      <div className="mb-1 flex items-center gap-2">
        <CreditCard size={18} className="text-ink-faint" />
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
      </div>
      <p className="mb-6 text-[13px] text-ink-faint">{pageDescription}</p>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as CourseEnrolmentPaymentStatus | "")}
          className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] outline-none"
        >
          <option value="">All statuses</option>
          <option value="paid">Paid</option>
          <option value="created">Created (not completed)</option>
          <option value="failed">Failed</option>
        </select>
        <label className="flex items-center gap-1.5 text-[13px] text-ink-faint">
          From
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] outline-none"
          />
        </label>
        <label className="flex items-center gap-1.5 text-[13px] text-ink-faint">
          To
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] outline-none"
          />
        </label>
        <input
          type="text"
          value={userQuery}
          onChange={(e) => setUserQuery(e.target.value)}
          placeholder="Search by name or email…"
          className="h-9 min-w-[220px] rounded-lg border border-line bg-surface px-3 text-[13px] outline-none"
        />
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] outline-none"
        >
          <option value="">All courses</option>
          {courseOptions.map((c) => (
            <option key={c.course_id} value={c.course_id}>{c.course_title}</option>
          ))}
        </select>
      </div>

      {isLoading && <p className="text-sm text-ink-faint">Loading…</p>}
      {isError && <p className="text-sm text-danger">Couldn&apos;t load course payment history.</p>}

      {payments && payments.length > 0 && filteredPayments.length === 0 && (
        <p className="rounded-[10px] border border-line bg-surface p-5 text-sm text-ink-faint">
          No course payments match these filters.
        </p>
      )}
      {payments && payments.length === 0 && (
        <p className="rounded-[10px] border border-line bg-surface p-5 text-sm text-ink-faint">
          No course payments yet.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {filteredPayments.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 rounded-[10px] border border-line bg-surface p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-medium text-ink">{p.course_title} — {formatRupees(p.amount)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${paymentStatusStyle[p.status]}`}>
                  {paymentStatusLabel[p.status]}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] text-ink-faint">
                {p.user_name} ({p.user_email})
              </div>
              <div className="mt-1 text-[11.5px] text-ink-faint">
                Order ID: {p.razorpay_order_id ?? "— (free checkout, 100% coupon)"} ·{" "}
                Created {formatDate(p.created_at)}
                {p.paid_at ? ` · Paid ${formatDate(p.paid_at)}` : ""}
              </div>
              {p.discount_amount > 0 && (
                <div className="mt-0.5 text-[11.5px] text-ink-faint">
                  Coupon {p.coupon_code ?? "—"} applied — −{formatRupees(p.discount_amount)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
