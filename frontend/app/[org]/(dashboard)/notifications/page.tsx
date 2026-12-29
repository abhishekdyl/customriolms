"use client";

import { useState } from "react";
import { History, MessageCircle, MessageSquare, Server } from "lucide-react";
import type { ComponentType } from "react";
import { Topbar } from "@/components/shell/topbar";
import { SmtpTab } from "@/components/shell/notifications/smtp-tab";
import { TemplatesTab } from "@/components/shell/notifications/templates-tab";
import { EmailLogTab } from "@/components/shell/notifications/email-log-tab";
import { WhatsAppTab } from "@/components/shell/notifications/whatsapp-tab";
import { WhatsAppLogTab } from "@/components/shell/notifications/whatsapp-log-tab";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

// "Automatic reminders" lives as a sub-tab inside SmtpTab now (alongside
// Sending / Is it running?), matching the reference "Email delivery"
// page's own 3 sub-tabs — so there's no separate top-level Rules tab
// anymore.
type TabId = "smtp" | "templates" | "log" | "whatsapp" | "whatsapp-log";
const tabs: [TabId, string, ComponentType<{ size?: number; className?: string }>][] = [
  ["smtp", "Email delivery", Server],
  ["templates", "Email templates", MessageSquare],
  ["log", "Email log", History],
  ["whatsapp", "WhatsApp", MessageCircle],
  ["whatsapp-log", "WhatsApp log", History],
];

// Language Customisation (see lib/ui-strings.ts) — keyed by tab id since
// two tabs here happen to share no text with anything else in the app.
const TAB_LABEL_KEYS: Record<TabId, string> = {
  smtp: "notifications.tab_smtp",
  templates: "notifications.tab_templates",
  log: "notifications.tab_log",
  whatsapp: "notifications.tab_whatsapp",
  "whatsapp-log": "notifications.tab_whatsapp_log",
};

export default function NotificationsPage() {
  const [tab, setTab] = useState<TabId>("smtp");
  const pageTitle = useUIString("nav.notifications");
  const { data: resolvedStrings } = useResolvedUIStrings();
  const tabLabel = (id: TabId, fallback: string) => {
    const key = TAB_LABEL_KEYS[id];
    return resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? fallback;
  };
  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <div className="flex flex-col md:flex-row gap-1.5 md:gap-0 p-1 mb-6 bg-line-soft rounded-[10px] w-full md:w-[580px]">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id} type="button" onClick={() => setTab(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg ${tab === id ? "bg-surface" : ""}`}
            >
              <Icon size={13} className={tab === id ? "text-primary" : "text-ink-faint"} />
              <span className={`text-[12.5px] ${tab === id ? "text-ink font-semibold" : "text-ink-faint"}`}>{tabLabel(id, label)}</span>
            </button>
          ))}
        </div>
        {tab === "smtp" && <SmtpTab />}
        {tab === "templates" && <TemplatesTab />}
        {tab === "log" && <EmailLogTab />}
        {tab === "whatsapp" && <WhatsAppTab />}
        {tab === "whatsapp-log" && <WhatsAppLogTab />}
      </div>
    </div>
  );
}
