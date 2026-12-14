"use client";
import { use } from "react";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { DangerZoneCard } from "@/components/shell/settings/cards";
import { SettingsBreadcrumb } from "@/components/shell/settings/breadcrumb";

export default function SettingsDangerZonePage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const { data: org, isLoading } = useMyOrg();
  if (isLoading || !org) return <div className="p-8 text-sm text-ink-faint">Loading…</div>;
  return (
    <div className="max-w-[640px] overflow-auto p-5 md:p-8">
      <SettingsBreadcrumb org={orgSlug} subLabelKey="nav.settings_danger_zone" />
      <DangerZoneCard org={org} />
    </div>
  );
}
