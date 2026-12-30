"use client";

import { use } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SectionTabs, RECOGNITION_TABS } from "@/components/shell/settings/org-settings-tabs";
import { CertificatesTab } from "@/components/shell/recognition/certificates-tab";
import { useUIString } from "@/lib/hooks/use-ui-strings";

// CertificatesTab manages its own search box internally
// (recognition.search_cert_placeholder) — no Topbar search here.
export default function RecognitionCertificatesPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.certificates");

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <SectionTabs org={orgSlug} tabs={RECOGNITION_TABS} />
        <CertificatesTab />
      </div>
    </div>
  );
}
