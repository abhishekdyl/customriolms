import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

# before_due/on_due/overdue fire relative to a COURSE's own due date
# (existing behaviour, unchanged). on_date/weekly/monthly are calendar-
# based schedules — see ReminderRule's own docstring for the full split.
Trigger = Literal["before_due", "on_due", "overdue", "on_date", "weekly", "monthly"]
Channel = Literal["email", "inapp", "push"]
TargetScope = Literal["all", "course"]
CALENDAR_TRIGGERS = ("on_date", "weekly", "monthly")


EmailLook = Literal["card", "banner", "line", "letter"]
# Which category tab (Email templates page) a template is grouped under —
# a UI grouping only, unrelated to which trigger actually sends it.
TemplateCategory = Literal["account", "course", "certificate"]


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    subject: str = Field(min_length=1, max_length=300)
    greeting: str = Field(default="Hi {{learner_name}},", max_length=300)
    body: str
    button_label: str = Field(default="", max_length=100)
    # May contain {{merge_field}} tokens, rendered the same way Subject/
    # Text are. "" = button_label alone won't actually be clickable.
    button_url: str = Field(default="", max_length=500)
    below_button_text: str = Field(default="", max_length=300)
    # None = "Same as the org's default Look" — see org_smtp_settings.email_look.
    look_override: EmailLook | None = None
    category: TemplateCategory = "course"


class TemplateOut(TemplateIn):
    id: uuid.UUID
    editable: bool
    # True once any of this template's fields differ from what
    # notification_service.DEFAULT_TEMPLATES originally seeded — the
    # Accounts-tab-style "Original"/"Yours" badge (see
    # notification_service.template_is_customized).
    customized: bool = False

    class Config:
        from_attributes = True


class TemplatePreviewIn(BaseModel):
    """Optional sample values for the live preview pane — any field left
    out falls back to a made-up example (see notification_service's
    SAMPLE_MERGE_VALUES), so the preview never needs the editor to fill
    in every merge field before showing something. The draft_* fields,
    when given, override the saved template's own fields just for this
    render — the editor sends its current unsaved draft so the preview
    stays live without saving on every keystroke."""
    sample: dict[str, str] = {}
    draft_greeting: str | None = None
    draft_body: str | None = None
    draft_button_label: str | None = None
    draft_button_url: str | None = None
    draft_below_button_text: str | None = None
    draft_look_override: EmailLook | None = None


class TemplatePreviewOut(BaseModel):
    html: str


class LookSettingsIn(BaseModel):
    email_look: EmailLook = "banner"
    closing_lines: str = Field(default="", max_length=2000)


class LookSettingsOut(BaseModel):
    email_look: EmailLook
    closing_lines: str
    # Read-only here — set from the Org Settings/Branding page, not this
    # one; shown so the Look tab's preview reflects it (see the tab's own
    # "Uses your logo and colour from Branding" note).
    brand_color: str
    logo_url: str | None = None


class RuleIn(BaseModel):
    trigger: Trigger
    # before_due/overdue only — offset in days from the course's due date.
    days: int = Field(default=0, ge=0, le=365)
    channels: list[Channel] = []
    enabled: bool = True

    # ---- on_date/weekly/monthly only (ignored for before_due/on_due/overdue) ----
    fire_time: str = Field(default="09:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    fire_date: date | None = None  # on_date
    interval: int = Field(default=1, ge=1, le=52)  # weekly/monthly: every N weeks/months
    days_of_week: list[int] = []  # weekly — 0=Mon..6=Sun
    day_of_month: int | None = Field(default=None, ge=1, le=31)  # monthly
    end_date: date | None = None  # weekly/monthly — "till date", optional
    target_scope: TargetScope = "all"
    course_id: uuid.UUID | None = None
    subject: str = Field(default="Reminder", min_length=1, max_length=300)
    message: str = Field(default="This is a scheduled reminder.", min_length=1)

    @model_validator(mode="after")
    def _validate_calendar_fields(self):
        if self.trigger not in CALENDAR_TRIGGERS:
            return self
        if self.trigger == "on_date" and self.fire_date is None:
            raise ValueError("on_date reminders need a date")
        if self.trigger == "weekly" and not self.days_of_week:
            raise ValueError("weekly reminders need at least one day of the week")
        if self.trigger == "weekly" and any(d < 0 or d > 6 for d in self.days_of_week):
            raise ValueError("days_of_week must be 0 (Monday) through 6 (Sunday)")
        if self.trigger == "monthly" and self.day_of_month is None:
            raise ValueError("monthly reminders need a day of the month")
        if self.target_scope == "course" and self.course_id is None:
            raise ValueError("Pick a course when the target is a specific course's users")
        if self.trigger in ("weekly", "monthly") and self.end_date and self.fire_date and self.end_date < self.fire_date:
            raise ValueError("End date can't be before the start date")
        return self


class RuleOut(RuleIn):
    id: uuid.UUID
    # Read-only — set by the backend (see notification_service's
    # compute_next_fire/fire_rule), not something the frontend sends.
    next_fire_at: datetime | None = None
    last_fired_at: datetime | None = None

    class Config:
        from_attributes = True


class SmtpIn(BaseModel):
    use_custom: bool = False
    host: str = ""
    port: int = Field(default=587, ge=1, le=65535)
    encryption: Literal["TLS", "SSL", "None"] = "TLS"
    username: str = ""
    password: str | None = None  # None = keep the stored password
    from_name: str = ""
    from_email: str = ""
    # 0 = no limit — see OrgSmtpSettings.rate_limit_per_hour's docstring.
    rate_limit_per_hour: int = Field(default=0, ge=0, le=100_000)


FallbackStatus = Literal["none", "requested", "approved", "denied"]


class SmtpOut(BaseModel):
    use_custom: bool
    host: str
    port: int
    encryption: str
    username: str
    has_password: bool
    from_name: str
    from_email: str
    rate_limit_per_hour: int
    fallback_status: FallbackStatus


class SmtpTestIn(BaseModel):
    # "" = send to the logged-in admin's own email, same as the old
    # behaviour — the Sending tab's "Send a test email to" field lets
    # them target anyone instead.
    to_addr: str = ""


class SmtpTestResult(BaseModel):
    ok: bool
    detail: str


class SmtpStatusOut(BaseModel):
    """The "Is it running?" tab — a quick, read-only connectivity check,
    not a full send. `configured` mirrors resolve_send_source's own
    tri-state (org/platform/none); `connect_ok` is only attempted when
    configured isn't "none"."""
    configured: Literal["org", "platform", "none"]
    connect_ok: bool | None = None  # None = not attempted (nothing configured)
    detail: str = ""
    last_sent_at: datetime | None = None
    last_error: str | None = None
    sent_last_hour: int = 0
    rate_limit_per_hour: int = 0


class PlatformSmtpIn(BaseModel):
    host: str = ""
    port: int = Field(default=587, ge=1, le=65535)
    encryption: Literal["TLS", "SSL", "None"] = "TLS"
    username: str = ""
    password: str | None = None  # None = keep the stored password
    from_name: str = ""
    from_email: str = ""


class PlatformSmtpOut(BaseModel):
    host: str
    port: int
    encryption: str
    username: str
    has_password: bool
    from_name: str
    from_email: str


class OrgFallbackRequestOut(BaseModel):
    org_id: uuid.UUID
    org_name: str
    status: FallbackStatus
    requested_at: datetime | None = None
    decided_at: datetime | None = None

    class Config:
        from_attributes = True


class EmailLogOut(BaseModel):
    id: uuid.UUID
    to_addr: str
    to_name: str = ""
    subject: str
    kind: str = ""
    source: Literal["org", "platform", "none"]
    status: Literal["sent", "failed", "skipped"]
    detail: str
    created_at: datetime

    class Config:
        from_attributes = True


class PlatformEmailLogOut(EmailLogOut):
    org_id: uuid.UUID
    org_name: str


class EmailLogPage(BaseModel):
    """Paginated envelope for the Email log page's table — same shape as
    the Audit Log page's AuditLogPage, for the same reason (see that
    schema's docstring)."""
    items: list[EmailLogOut]
    total: int
    page: int
    page_size: int
    sent_count: int
    failed_count: int
    skipped_count: int


class EmailLogBulkDeleteRequest(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1)


class EmailLogBulkDeleteResponse(BaseModel):
    deleted_count: int


# ---------- WhatsApp ----------
WhatsAppKind = Literal["certificate_earned", "course_launch", "webinar_scheduled"]
# Shared by the Course Launch / Webinar "Notify via WhatsApp" actions —
# not the same TargetScope as ReminderRule's (that one's "all"/"course"
# only); this one adds "team", mirroring LiveClassTargetScope.
BroadcastScope = Literal["all", "team", "course", "individual"]


class WhatsAppSettingsIn(BaseModel):
    enabled: bool = False
    api_key: str | None = None  # None = keep the stored key
    from_number: str = ""


class WhatsAppSettingsOut(BaseModel):
    enabled: bool
    has_api_key: bool
    from_number: str


class WhatsAppTestResult(BaseModel):
    ok: bool
    detail: str


class WhatsAppTemplateIn(BaseModel):
    kind: WhatsAppKind
    template_name: str = Field(default="", max_length=120)
    lang_code: str = Field(default="en_US", max_length=10)


class WhatsAppTemplateOut(WhatsAppTemplateIn):
    id: uuid.UUID

    class Config:
        from_attributes = True


class WhatsAppLogOut(BaseModel):
    id: uuid.UUID
    to_phone: str
    kind: WhatsAppKind
    status: Literal["sent", "failed", "skipped"]
    detail: str
    created_at: datetime

    class Config:
        from_attributes = True


# Paginated envelope for the WhatsApp log page — same shape as the Email
# log and Audit Log pages' own.
class WhatsAppLogPage(BaseModel):
    items: list[WhatsAppLogOut]
    total: int
    page: int
    page_size: int
    sent_count: int
    failed_count: int
    skipped_count: int


class WhatsAppLogBulkDeleteRequest(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1)


class WhatsAppLogBulkDeleteResponse(BaseModel):
    deleted_count: int


class BroadcastTargetIn(BaseModel):
    """Who a Course Launch / Webinar WhatsApp notification goes to —
    shared shape for both POST .../notify-whatsapp endpoints."""
    scope: BroadcastScope = "all"
    team_id: uuid.UUID | None = None
    user_ids: list[uuid.UUID] = []

    @model_validator(mode="after")
    def _validate(self):
        if self.scope == "team" and self.team_id is None:
            raise ValueError("Pick a team when the target is one team's members")
        if self.scope == "individual" and not self.user_ids:
            raise ValueError("Pick at least one user when the target is a hand-picked list")
        return self


class BroadcastPreviewOut(BaseModel):
    """Shown before the admin actually commits to sending — so "23 users,
    5 without a phone on file" is known up front, not discovered one
    skipped row at a time in the log afterwards."""
    recipient_count: int
    without_phone_count: int


class BroadcastResultOut(BaseModel):
    sent: int
    failed: int
    skipped: int
