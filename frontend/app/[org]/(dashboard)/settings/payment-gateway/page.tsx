"use client";
import { use } from "react";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { RazorpayGatewayCard } from "@/components/shell/settings/cards";
import { SectionTabs, INTEGRATIONS_TABS } from "@/components/shell/settings/org-settings-tabs";

export default function SettingsPaymentGatewayPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const { data: org, isLoading } = useMyOrg();
  if (isLoading || !org) return <div className="p-8 text-sm text-ink-faint">Loading…</div>;
  return (
    <div className="max-w-[640px] overflow-auto p-5 md:p-8">
      <SectionTabs org={orgSlug} tabs={INTEGRATIONS_TABS} />
      <RazorpayGatewayCard org={org} />
    </div>
  );
}
