export const templateVars = ["{{learner_name}}", "{{course_title}}", "{{due_date}}", "{{org_name}}", "{{team_name}}", "{{manager_name}}"];

// before_due/on_due/overdue fire relative to a course's own due date
// (unchanged). on_date/weekly/monthly are calendar-based schedules —
// see the backend's ReminderRule model docstring for the full split.
export type Trigger = "before_due" | "on_due" | "overdue" | "on_date" | "weekly" | "monthly";
export type Channel = "email" | "inapp" | "push";
export type TargetScope = "all" | "course";
export const CALENDAR_TRIGGERS: Trigger[] = ["on_date", "weekly", "monthly"];

export type EmailLook = "card" | "banner" | "line" | "letter";

// Which Email-templates tab a template is grouped under — a UI grouping
// only, unrelated to which trigger actually sends it. "Skill ratings"
// and "Help" (from the reference mockup) aren't modeled here since
// nothing in this app sends such an email through a template yet.
export type TemplateCategory = "account" | "course" | "certificate";

export interface NotifTemplate {
  id: string; name: string; subject: string; greeting: string; body: string;
  button_label: string; button_url: string; below_button_text: string; look_override: EmailLook | null;
  category: TemplateCategory;
  editable: boolean;
  // True once any field differs from what this template was originally
  // seeded with — the "Original"/"Yours" badge.
  customized: boolean;
}

/** The org's default outbound-email layout + sign-off text (the "Look"
 * sub-tab) — brand_color/logo_url are read-only here (set from the Org
 * Settings/Branding page, not this one). */
export interface LookSettings {
  email_look: EmailLook;
  closing_lines: string;
  brand_color: string;
  logo_url: string | null;
}

export interface ReminderRule {
  id: string;
  trigger: Trigger;
  days: number;  // before_due/overdue only
  channels: Channel[];
  enabled: boolean;
  // on_date/weekly/monthly only (ignored otherwise) — optional on the
  // way in (the backend fills in a sane default for anything omitted),
  // always present on the way back out.
  fire_time?: string;  // "HH:MM", 24h, in the org's own timezone
  fire_date?: string | null;  // on_date — "YYYY-MM-DD"
  interval?: number;  // weekly/monthly — every N weeks/months
  days_of_week?: number[];  // weekly — 0=Mon..6=Sun
  day_of_month?: number | null;  // monthly
  end_date?: string | null;  // weekly/monthly — "till date", optional
  target_scope?: TargetScope;
  course_id?: string | null;
  subject?: string;
  message?: string;
  // Read-only, set by the backend.
  next_fire_at?: string | null;
  last_fired_at?: string | null;
}

/** Org's own SMTP ▸ approved platform fallback ▸ nowhere to send — see
 * notification_service.resolve_send_source on the backend. */
export type FallbackStatus = "none" | "requested" | "approved" | "denied";

export interface SmtpSettings {
  use_custom: boolean; host: string; port: number; encryption: "TLS" | "SSL" | "None";
  username: string; has_password: boolean; from_name: string; from_email: string;
  rate_limit_per_hour: number;
  fallback_status: FallbackStatus;
}

/** The "Is it running?" tab — a quick connectivity check plus the most
 * recent real send's own outcome, without sending anything new. */
export interface SmtpStatus {
  configured: "org" | "platform" | "none";
  connect_ok: boolean | null;
  detail: string;
  last_sent_at: string | null;
  last_error: string | null;
  sent_last_hour: number;
  rate_limit_per_hour: number;
}

export interface PlatformSmtpSettings {
  host: string; port: number; encryption: "TLS" | "SSL" | "None";
  username: string; has_password: boolean; from_name: string; from_email: string;
}

export interface OrgFallbackRequest {
  org_id: string; org_name: string; status: FallbackStatus;
  requested_at: string | null; decided_at: string | null;
}

/** One row of the "kis ko kab kaunsa mail gaya" audit trail — see
 * notification_service.log_email on the backend. */
export interface EmailLogEntry {
  id: string; to_addr: string; to_name: string; subject: string; kind: string;
  source: "org" | "platform" | "none";
  status: "sent" | "failed" | "skipped";
  detail: string; created_at: string;
}
export interface PlatformEmailLogEntry extends EmailLogEntry {
  org_id: string; org_name: string;
}

/** Paginated envelope for the Email log page — same shape as the Audit
 * Log page's AuditLogPage. */
export interface EmailLogPage {
  items: EmailLogEntry[];
  total: number; page: number; page_size: number;
  sent_count: number; failed_count: number; skipped_count: number;
}

// ----- WhatsApp -----
export type WhatsAppKind = "certificate_earned" | "course_launch" | "webinar_scheduled";
/** Shared by Course Launch / Webinar "Notify via WhatsApp" — adds "team"
 * on top of ReminderRule's own all/course split (see backend's
 * BroadcastScope), the one audience shape neither a course nor "all"
 * can express on its own. */
export type BroadcastScope = "all" | "team" | "course" | "individual";

export const whatsappKindLabel: Record<WhatsAppKind, string> = {
  certificate_earned: "Certificate earned",
  course_launch: "Course launch",
  webinar_scheduled: "Webinar / live session scheduled",
};

export interface WhatsAppSettings {
  enabled: boolean;
  has_api_key: boolean;
  from_number: string;
}

export interface WhatsAppTemplate {
  kind: WhatsAppKind;
  template_name: string;
  lang_code: string;
}

/** One row of the "kis ko kab kaunsa WhatsApp gaya" audit trail — see
 * whatsapp_service.log_send on the backend. */
export interface WhatsAppLogEntry {
  id: string; to_phone: string; kind: WhatsAppKind;
  status: "sent" | "failed" | "skipped";
  detail: string; created_at: string;
}

/** Paginated envelope for the WhatsApp log page — same shape as the
 * Email log and Audit Log pages' own. */
export interface WhatsAppLogPage {
  items: WhatsAppLogEntry[];
  total: number; page: number; page_size: number;
  sent_count: number; failed_count: number; skipped_count: number;
}

export interface BroadcastTarget {
  scope: BroadcastScope;
  team_id?: string | null;
  user_ids?: string[];
}

export interface BroadcastPreview {
  recipient_count: number;
  without_phone_count: number;
}

export interface BroadcastResult {
  sent: number;
  failed: number;
  skipped: number;
}

export const triggerLabel: Record<Trigger, string> = {
  before_due: "Before due date",
  on_due: "On due date",
  overdue: "After becoming overdue",
  on_date: "On a specific date",
  weekly: "Weekly",
  monthly: "Monthly",
};

export const weekdayLabel = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // index = 0..6, matches backend's days_of_week
