"use client";
import { use } from "react";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { CustomCourseFieldsCard } from "@/components/shell/courses/custom-course-fields-card";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { hasCapability } from "@/lib/capabilities";
import { useUIString } from "@/lib/hooks/use-ui-strings";

export default function CustomCourseFieldsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const { data: me } = useCurrentUser();
  const canManage = hasCapability(me, "course_fields.manage");
  const pageTitle = useUIString("nav.course_fields");
  return (
    <div className="p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
      <CustomCourseFieldsCard canManage={canManage} />
    </div>
  );
}
