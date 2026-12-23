"use client";
import { useState } from "react";
import { Ticket, Plus, History, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  useCourseCoupons, useCreateCourseCoupon, useUpdateCourseCoupon, useDeleteCourseCoupon, useCourseCouponRedemptions,
} from "@/lib/hooks/use-coupons";
import { useCourses } from "@/lib/hooks/use-courses";
import { ApiError } from "@/lib/api-client";
import { formatRupees, formatDate } from "@/lib/org-display";
import type { CourseCoupon, CourseCouponCreate, CourseCouponScope, DiscountType } from "@/lib/types";

/** datetime-local <input> wants "YYYY-MM-DDTHH:mm" in LOCAL time, not an
 * ISO string — used to prefill the Edit dialog from an existing coupon's
 * starts_at/ends_at (which come back as UTC ISO strings). */
function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Shared by New/Edit — same fields either way. code/scope/course_id are
 * never editable once created (see CourseCouponUpdate's own docstring),
 * so those render as plain read-only text in edit mode. */
function CourseCouponFormDialog({ coupon, onClose }: { coupon?: CourseCoupon; onClose: () => void }) {
  const create = useCreateCourseCoupon();
  const update = useUpdateCourseCoupon();
  const { data: courses } = useCourses();
  const isEdit = !!coupon;
  const [code, setCode] = useState(coupon?.code ?? "");
  const [discountType, setDiscountType] = useState<DiscountType>(coupon?.discount_type ?? "percent");
  const [discountValue, setDiscountValue] = useState(coupon ? String(coupon.discount_value) : "");
  const [scope, setScope] = useState<CourseCouponScope>(coupon?.scope ?? "org_wide");
  const [courseId, setCourseId] = useState(coupon?.course_id ?? "");
  const [startsAt, setStartsAt] = useState(toDatetimeLocal(coupon?.starts_at ?? null));
  const [endsAt, setEndsAt] = useState(toDatetimeLocal(coupon?.ends_at ?? null));
  const [maxRedemptions, setMaxRedemptions] = useState(coupon?.max_redemptions != null ? String(coupon.max_redemptions) : "");
  const [perUserLimit, setPerUserLimit] = useState(coupon?.per_user_limit != null ? String(coupon.per_user_limit) : (isEdit ? "" : "1"));

  const mutation = isEdit ? update : create;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: CourseCouponCreate = {
      code: code.trim(),
      discount_type: discountType,
      discount_value: Number(discountValue),
      scope,
      course_id: scope === "course" ? courseId : null,
      starts_at: startsAt ? new Date(startsAt).toISOString() : null,
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      max_redemptions: maxRedemptions ? Number(maxRedemptions) : null,
      per_user_limit: perUserLimit ? Number(perUserLimit) : null,
      active: coupon?.active ?? true,
    };
    if (isEdit) {
      update.mutate({ id: coupon!.id, ...body }, { onSuccess: onClose });
    } else {
      create.mutate(body, { onSuccess: onClose });
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit coupon — ${coupon!.code}` : "New coupon — course enrolment"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex max-h-[70vh] flex-col gap-3.5 overflow-y-auto p-6">
          {mutation.isError && (
            <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              {mutation.error instanceof ApiError ? mutation.error.message : "Something went wrong."}
            </p>
          )}
          {isEdit ? (
            <div>
              <Label className="mb-1.5 block">Code</Label>
              <p className="text-sm text-ink-faint">
                {code} <span className="text-xs">(can&apos;t be changed — deactivate and create a new coupon instead)</span>
              </p>
            </div>
          ) : (
            <div>
              <Label className="mb-1.5 block">Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SAVE20" required />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Discount type</Label>
              <select
                value={discountType} onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
              >
                <option value="percent">Percent off</option>
                <option value="flat">Flat amount off (₹)</option>
              </select>
            </div>
            <div>
              <Label className="mb-1.5 block">{discountType === "percent" ? "Percent (1-100)" : "Amount (₹)"}</Label>
              <Input
                type="number" min={1} max={discountType === "percent" ? 100 : undefined} required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
          </div>
          {isEdit ? (
            <div>
              <Label className="mb-1.5 block">Applies to</Label>
              <p className="text-sm text-ink-faint">
                {scope === "org_wide" ? "Any paid course in this org" : courses?.find((c) => c.id === courseId)?.title ?? "One specific course"}
                {" "}<span className="text-xs">(can&apos;t be changed)</span>
              </p>
            </div>
          ) : (
            <>
              <div>
                <Label className="mb-1.5 block">Applies to</Label>
                <select
                  value={scope} onChange={(e) => setScope(e.target.value as CourseCouponScope)}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
                >
                  <option value="org_wide">Any paid course in this org</option>
                  <option value="course">One specific course</option>
                </select>
              </div>
              {scope === "course" && (
                <div>
                  <Label className="mb-1.5 block">Course</Label>
                  <select
                    value={courseId} onChange={(e) => setCourseId(e.target.value)} required
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
                  >
                    <option value="" disabled>Choose a course…</option>
                    {courses?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <p className="mt-1 text-[11px] text-ink-faint">Only works if paid enrolment is enabled on the chosen course.</p>
                </div>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Starts at (optional)</Label>
              <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              {isEdit && startsAt && new Date(startsAt) > new Date() && (
                <p className="mt-1 text-[11px] text-amber">
                  This coupon won&apos;t be usable until this date/time — clear this field for it to work immediately.
                </p>
              )}
            </div>
            <div>
              <Label className="mb-1.5 block">Ends at (optional)</Label>
              <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Max total redemptions (optional)</Label>
              <Input type="number" min={1} value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} placeholder="Unlimited" />
            </div>
            <div>
              <Label className="mb-1.5 block">Per-learner limit (optional)</Label>
              <Input type="number" min={1} value={perUserLimit} onChange={(e) => setPerUserLimit(e.target.value)} placeholder="Unlimited" />
            </div>
          </div>
          <Button type="submit" className="mt-2" disabled={mutation.isPending}>
            {mutation.isPending ? (isEdit ? "Saving…" : "Creating…") : isEdit ? "Save changes" : "Create coupon"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RedemptionsDialog({ coupon, onClose }: { coupon: CourseCoupon; onClose: () => void }) {
  const { data: redemptions, isLoading } = useCourseCouponRedemptions(coupon.id);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Usage — {coupon.code}</DialogTitle>
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto p-6">
          {isLoading && <p className="text-xs text-ink-faint">Loading…</p>}
          {redemptions && redemptions.length === 0 && <p className="text-xs text-ink-faint">Not redeemed by anyone yet.</p>}
          {redemptions?.map((r) => (
            <div key={r.id} className="rounded-lg border border-line p-3 text-xs">
              <div className="font-medium text-ink">{r.user_name}</div>
              <div className="mt-0.5 text-ink-faint">
                Saved {formatRupees(r.discount_amount)} · {formatDate(r.redeemed_at)}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteCourseCouponDialog({ coupon, onClose }: { coupon: CourseCoupon; onClose: () => void }) {
  const del = useDeleteCourseCoupon();
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete coupon {coupon.code}?</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3.5 p-6">
          <p className="text-sm text-ink-soft">
            This permanently removes the coupon. If it&apos;s already been redeemed by a learner, deleting isn&apos;t
            allowed — deactivate it instead.
          </p>
          {del.isError && (
            <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              {del.error instanceof ApiError ? del.error.message : "Something went wrong."}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="destructive" disabled={del.isPending} onClick={() => del.mutate(coupon.id, { onSuccess: onClose })}>
              {del.isPending ? "Deleting…" : "Delete coupon"}
            </Button>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function CourseCouponsPage() {
  const { data: coupons, isLoading, isError } = useCourseCoupons();
  const { data: courses } = useCourses();
  const update = useUpdateCourseCoupon();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CourseCoupon | null>(null);
  const [viewing, setViewing] = useState<CourseCoupon | null>(null);
  const [deleting, setDeleting] = useState<CourseCoupon | null>(null);

  const courseTitle = (id: string | null) => (id ? courses?.find((c) => c.id === id)?.title ?? "Unknown course" : null);

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-head text-xl text-ink">Course Coupons</h1>
          <p className="mt-0.5 text-sm text-ink-faint">
            Discount codes for paid course enrolment — a learner applies one of these when they pay to enrol.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" /> New coupon
        </Button>
      </div>

      {isLoading && <p className="text-sm text-ink-faint">Loading coupons…</p>}
      {isError && <p className="text-sm text-danger">Couldn&apos;t load coupons.</p>}
      {coupons && coupons.length === 0 && <p className="text-sm text-ink-faint">No coupons yet — create one to get started.</p>}

      <div className="flex flex-col gap-2">
        {coupons?.map((c) => (
          <div key={c.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
              <Ticket className="h-4 w-4 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-ink">{c.code}</span>
                <span className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] font-medium text-ink-soft">
                  {c.discount_type === "percent" ? `${c.discount_value}% off` : `${formatRupees(c.discount_value)} off`}
                </span>
                {!c.active && <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger">Inactive</span>}
                {c.active && c.starts_at && new Date(c.starts_at) > new Date() && (
                  <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">
                    Starts {formatDate(c.starts_at)}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-ink-faint">
                {c.scope === "org_wide" ? "Any paid course" : courseTitle(c.course_id) ?? "One course"} ·{" "}
                Used {c.redemption_count}{c.max_redemptions != null ? ` / ${c.max_redemptions}` : ""} times
                {c.ends_at ? ` · Expires ${formatDate(c.ends_at)}` : ""}
              </div>
            </div>
            <Button variant="ghost" size="icon" title="Usage history" onClick={() => setViewing(c)}>
              <History className="h-3.5 w-3.5 text-ink-soft" />
            </Button>
            <Button variant="ghost" size="icon" title="Edit coupon" onClick={() => setEditing(c)}>
              <Pencil className="h-3.5 w-3.5 text-ink-soft" />
            </Button>
            <Button variant="ghost" size="icon" title="Delete coupon" onClick={() => setDeleting(c)}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-ink-faint">Active</span>
              <Switch
                checked={c.active}
                onCheckedChange={(checked) => update.mutate({ id: c.id, active: checked })}
              />
            </div>
          </div>
        ))}
      </div>

      {creating && <CourseCouponFormDialog onClose={() => setCreating(false)} />}
      {editing && <CourseCouponFormDialog coupon={editing} onClose={() => setEditing(null)} />}
      {viewing && <RedemptionsDialog coupon={viewing} onClose={() => setViewing(null)} />}
      {deleting && <DeleteCourseCouponDialog coupon={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}
