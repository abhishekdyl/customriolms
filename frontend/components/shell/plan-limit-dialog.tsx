"use client";
import { useParams, useRouter } from "next/navigation";
import { TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCurrentUser } from "@/lib/hooks/use-auth";

/**
 * Popup shown whenever an action is blocked by a plan limit — course
 * count, seat count, or any future one — rather than just leaving the
 * error as inline red text. See app/core/errors.py's
 * plan_limit_exception and api-client.ts's PLAN_LIMIT_ERROR_CODE: a
 * caller checks `error.code === PLAN_LIMIT_ERROR_CODE` and renders this
 * instead of its usual error paragraph.
 *
 * Only an Org Admin can actually act on this (Billing is ORG_ADMIN-only
 * — see sidebar.tsx) — a Team Lead or custom role hitting the same
 * limit sees the message but no broken link into a page they can't
 * open.
 */
export function PlanLimitDialog({ message, onClose }: { message: string; onClose: () => void }) {
  const router = useRouter();
  const { org } = useParams<{ org: string }>();
  const { data: me } = useCurrentUser();
  const canOpenBilling = me?.role === "org_admin";

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan limit reached</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3.5 p-6">
          <p className="text-sm text-ink-soft">{message}</p>
          {canOpenBilling ? (
            <Button onClick={() => router.push(`/${org}/billing#upgrade`)}>
              <TrendingUp className="mr-1.5 h-3.5 w-3.5" /> Upgrade Plan
            </Button>
          ) : (
            <p className="text-xs text-ink-faint">Ask your Org Admin to upgrade the plan to raise this limit.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
