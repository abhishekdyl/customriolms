import asyncio
import html as html_lib
import logging
import re
import smtplib
import ssl
import uuid
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.course import Course
from app.models.notification import EmailLog, NotificationTemplate, OrgSmtpSettings, PlatformSmtpSettings, ReminderRule
from app.models.org import Org
from app.models.platform_settings import SINGLETON_ID
from app.models.user import User, UserStatus
from app.schemas.notification import (
    LookSettingsIn, LookSettingsOut, OrgFallbackRequestOut, PlatformSmtpIn, PlatformSmtpOut,
    SmtpOut, SmtpIn, SmtpStatusOut,
)
from app.services import storage_service

logger = logging.getLogger(__name__)

SIGN = "— {{org_name}} Learning"
# Subject/greeting/body/button split out of what used to be one freeform
# body blob — see this feature's migration docstring. Button fields are
# "" for every template except Welcome invite, which is the one that
# actually needs a call-to-action.
# Fields are (name, subject, greeting, body, button_label, button_url,
# below_button_text, editable, category). button_url is left blank for
# every seeded template — these aren't wired into any real send trigger
# yet (see this module's own notes elsewhere), so there's no real link
# to default it to; an admin fills it in once they want the button live.
DEFAULT_TEMPLATES = [
    ("Deadline approaching", "{{course_title}} is due soon", "Hi {{learner_name}},",
     "Just a reminder that \"{{course_title}}\" is due on {{due_date}}. You can pick up right where you left off.",
     "", "", "", True, "course"),
    ("Overdue notice", "{{course_title}} is now overdue", "Hi {{learner_name}},",
     "\"{{course_title}}\" was due on {{due_date}} and hasn't been completed yet. Please finish it as soon as possible.",
     "", "", "", True, "course"),
    ("Course assigned", "New course assigned: {{course_title}}", "Hi {{learner_name}},",
     "You've been assigned \"{{course_title}}\" by {{manager_name}}. Due by {{due_date}}.",
     "", "", "", True, "course"),
    ("Certificate earned", "You earned a certificate!", "Congratulations {{learner_name}},",
     "You've completed \"{{course_title}}\" and earned a certificate. View it in your app.",
     "", "", "", True, "certificate"),
    ("Welcome invite", "You're invited to {{org_name}} Learning", "Hi {{learner_name}},",
     "{{manager_name}} has invited you to {{org_name}}'s learning platform. Set your password to get started.",
     "Activate my account", "", "", False, "account"),
]
EMAIL_LOOKS = ("card", "banner", "line", "letter")
# The Email templates page's category tabs, in display order. "Skill
# ratings" and "Help" (from the reference mockup) aren't included —
# nothing in this app sends a skill-rating or help/support email through
# a NotificationTemplate yet, so an empty tab for them would just be
# confusing; add one here once such a template actually exists.
TEMPLATE_CATEGORIES = ("account", "course", "certificate")
# Every template's merge-field catalog — same set for all five today
# (none of them is tied to anything richer yet), shown by the editor's
# "Details you can use" picker. Kept here (not computed from body text)
# so the picker can offer a field even on a template whose text doesn't
# currently use it.
TEMPLATE_MERGE_FIELDS = ["learner_name", "course_title", "due_date", "manager_name", "org_name"]
SAMPLE_MERGE_VALUES = {
    "learner_name": "Meera Nair", "course_title": "Prevention of sexual harassment",
    "due_date": "31 March 2027", "manager_name": "Vikas Yadav", "org_name": "Sonalika Training Portal",
}
_DEFAULT_TEMPLATES_BY_NAME = {
    name: (subject, greeting, body, button_label, button_url, below_button_text)
    for name, subject, greeting, body, button_label, button_url, below_button_text, _editable, _category in DEFAULT_TEMPLATES
}


def template_is_customized(template: NotificationTemplate) -> bool:
    """The Accounts-tab-style "Original"/"Yours" badge: True once any
    field differs from what this template was originally seeded with.
    A template the org created itself (not in DEFAULT_TEMPLATES at all)
    is always "Yours"."""
    original = _DEFAULT_TEMPLATES_BY_NAME.get(template.name)
    if original is None:
        return True
    subject, greeting, body, button_label, button_url, below_button_text = original
    return (
        template.subject != subject or template.greeting != greeting or template.body != body
        or template.button_label != button_label or template.button_url != button_url
        or template.below_button_text != below_button_text
    )
DEFAULT_RULES = [
    ("before_due", 3, ["email", "inapp"], True),
    ("on_due", 0, ["email", "inapp"], True),
    ("overdue", 1, ["email", "inapp"], True),
    # No default calendar rule (on_date/weekly/monthly) is seeded — those
    # are opt-in, admin-authored schedules, unlike the three above which
    # are tied to a course's own due date and make sense as sane
    # defaults for every org.
]
WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]  # index = Python's date.weekday()


_MERGE_TOKEN = re.compile(r"\{\{(\w+)\}\}")


def render_merge_fields(text: str, variables: dict[str, str]) -> str:
    """Fills {{var}}-style placeholders into real values, line by line.
    A line that contains a placeholder with no value supplied (missing
    from `variables`, or blank) is dropped entirely rather than left with
    a half-filled gap — e.g. "This link works for {{days}} days." simply
    disappears for a template/context that has no `days` value, instead
    of printing "This link works for  days." A line with no placeholder
    at all always survives unchanged."""
    out_lines = []
    for line in text.split("\n"):
        tokens = _MERGE_TOKEN.findall(line)
        if tokens and any(not variables.get(t) for t in tokens):
            continue
        for t in tokens:
            line = line.replace(f"{{{{{t}}}}}", variables[t])
        out_lines.append(line)
    return "\n".join(out_lines)


def _logo_html(logo_url: str | None, brand_name: str, color: str) -> str:
    if logo_url:
        return f'<img src="{html_lib.escape(logo_url)}" alt="{html_lib.escape(brand_name)}" height="28" style="display:block;border:0;">'
    return f'<span style="color:{color};font-weight:700;font-family:Arial,Helvetica,sans-serif;font-size:15px;">{html_lib.escape(brand_name)}</span>'


def render_email_html(
    *, look: str, brand_color: str, brand_name: str, logo_url: str | None,
    greeting: str, body_text: str, button_label: str = "", button_url: str | None = None,
    below_button_text: str = "", closing_lines: str = "",
) -> str:
    """Wraps a template/rule's plain-text content into one of the four
    "Look" layouts (see the Look tab) — simple, inline-styled, table-based
    HTML so it renders consistently across email clients. `look` is
    already resolved (a template's own look_override, else the org's
    default email_look) by the caller; an unrecognised value falls back
    to "banner"."""
    if look not in EMAIL_LOOKS:
        look = "banner"
    esc = html_lib.escape
    body_html = "<br>".join(esc(line) for line in body_text.split("\n")) or "&nbsp;"
    is_letter = look == "letter"
    button_html = ""
    if button_label and (button_url or is_letter):
        if is_letter:  # "plain, like a personal email" — a link, not a boxed button
            button_html = (
                f'<tr><td style="padding:18px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;">'
                f'<a href="{esc(button_url or "#")}" style="color:{brand_color};">{esc(button_label)}</a></td></tr>'
            )
        else:
            button_html = (
                f'<tr><td style="padding:20px 0 0 0;"><a href="{esc(button_url or "#")}" '
                f'style="background:{brand_color};color:#ffffff;padding:12px 24px;border-radius:8px;'
                f'text-decoration:none;font-weight:600;font-family:Arial,Helvetica,sans-serif;font-size:14px;'
                f'display:inline-block;">{esc(button_label)}</a></td></tr>'
            )
    below_html = (
        f'<tr><td style="padding:12px 0 0 0;color:#8a8a9e;font-size:12px;font-family:Arial,Helvetica,sans-serif;">{esc(below_button_text)}</td></tr>'
        if below_button_text else ""
    )
    closing_html = (
        f'<p style="color:#9a9aae;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin-top:28px;">{esc(closing_lines)}</p>'
        if closing_lines else ""
    )
    content_block = (
        f'<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#14142b;line-height:1.5;">{esc(greeting)}</td></tr>'
        f'<tr><td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#32324a;line-height:1.6;">{body_html}</td></tr>'
        f"{button_html}{below_html}"
    )
    logo = _logo_html(logo_url, brand_name, brand_color if look != "banner" else "#ffffff")

    if look == "banner":
        inner = (
            f'<tr><td style="background:{brand_color};padding:20px 28px;border-radius:10px 10px 0 0;">{logo}</td></tr>'
            f'<tr><td style="padding:28px;"><table width="100%" cellpadding="0" cellspacing="0">{content_block}</table>{closing_html}</td></tr>'
        )
        wrap = f'<table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:10px;overflow:hidden;">{inner}</table>'
        bg = "#f4f4f8"
    elif look == "card":
        inner = (
            f'<tr><td style="padding:20px 28px 0 28px;">{logo}</td></tr>'
            f'<tr><td style="padding:16px 28px 28px 28px;"><table width="100%" cellpadding="0" cellspacing="0">{content_block}</table>{closing_html}</td></tr>'
        )
        wrap = f'<table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:10px;box-shadow:0 1px 3px rgba(20,20,43,0.1);">{inner}</table>'
        bg = "#eef0f7"
    elif look == "line":
        inner = (
            f'<tr><td style="padding:16px 4px 0 4px;">{logo}</td></tr>'
            f'<tr><td style="border-top:3px solid {brand_color};padding:16px 4px 0 4px;">'
            f'<table width="100%" cellpadding="0" cellspacing="0">{content_block}</table>{closing_html}</td></tr>'
        )
        wrap = f'<table width="480" cellpadding="0" cellspacing="0">{inner}</table>'
        bg = "#ffffff"
    else:  # letter — plain, like a personal email: no card, banner, or rule
        inner = f'<tr><td style="padding:4px;"><table width="100%" cellpadding="0" cellspacing="0">{content_block}</table>{closing_html}</td></tr>'
        wrap = f'<table width="480" cellpadding="0" cellspacing="0">{inner}</table>'
        bg = "#ffffff"

    return (
        f'<!DOCTYPE html><html><body style="margin:0;padding:0;background:{bg};">'
        f'<table width="100%" cellpadding="0" cellspacing="0" style="background:{bg};padding:24px 0;">'
        f'<tr><td align="center">{wrap}</td></tr></table></body></html>'
    )


async def _org_branding(db: AsyncSession, org_id: uuid.UUID) -> tuple[Org | None, str | None]:
    """(org row, presigned logo URL or None) — the two pieces of Org
    state render_email_html needs beyond the SMTP settings row's own
    email_look/closing_lines."""
    org = await db.get(Org, org_id)
    logo_url = None
    if org is not None and org.logo_key:
        try:
            logo_url = storage_service.presigned_get_url(org.logo_key)
        except Exception:
            logo_url = None
    return org, logo_url


async def render_template_preview(
    db: AsyncSession, org_id: uuid.UUID, template: NotificationTemplate, sample: dict[str, str],
    *, draft_greeting: str | None = None, draft_body: str | None = None, draft_button_label: str | None = None,
    draft_button_url: str | None = None, draft_below_button_text: str | None = None,
    draft_look_override: str | None = None,
) -> str:
    """The template editor's live preview pane — same renderer real sends
    would use (once/if a template is actually wired to a trigger), fed
    made-up example values instead of a real learner/course's data. The
    draft_* params, when given, override the saved template's own fields
    for this render only (nothing is persisted) — lets the editor preview
    unsaved changes without saving on every keystroke."""
    org, logo_url = await _org_branding(db, org_id)
    smtp_row = await get_smtp(db, org_id)
    greeting = draft_greeting if draft_greeting is not None else template.greeting
    body = draft_body if draft_body is not None else template.body
    button_label = draft_button_label if draft_button_label is not None else template.button_label
    button_url = draft_button_url if draft_button_url is not None else template.button_url
    below_button_text = draft_below_button_text if draft_below_button_text is not None else template.below_button_text
    look_override = draft_look_override if draft_look_override is not None else template.look_override
    look = look_override or smtp_row.email_look
    return render_email_html(
        look=look, brand_color=org.brand_color if org else "#14142B", brand_name=org.name if org else "",
        logo_url=logo_url, greeting=render_merge_fields(greeting, sample),
        body_text=render_merge_fields(body, sample), button_label=button_label,
        # "#" placeholder when the admin hasn't filled in a URL yet, so
        # the preview still shows what a button would look like.
        button_url=render_merge_fields(button_url, sample) if button_url else ("#" if button_label else None),
        below_button_text=render_merge_fields(below_button_text, sample),
        closing_lines=smtp_row.closing_lines,
    )


def template_out(t: NotificationTemplate) -> "TemplateOut":
    from app.schemas.notification import TemplateOut  # local import avoids a cycle at module load time
    return TemplateOut(
        id=t.id, name=t.name, subject=t.subject, greeting=t.greeting, body=t.body,
        button_label=t.button_label, button_url=t.button_url, below_button_text=t.below_button_text,
        look_override=t.look_override, category=t.category, editable=t.editable,
        customized=template_is_customized(t),
    )


async def list_templates(db: AsyncSession, org_id: uuid.UUID) -> list[NotificationTemplate]:
    rows = (await db.execute(
        select(NotificationTemplate).where(NotificationTemplate.org_id == org_id).order_by(NotificationTemplate.created_at, NotificationTemplate.name)
    )).scalars().all()
    if not rows:  # first visit: seed the org with the standard set
        for name, subject, greeting, body, button_label, button_url, below_button_text, editable, category in DEFAULT_TEMPLATES:
            db.add(NotificationTemplate(
                org_id=org_id, name=name, subject=subject, greeting=greeting, body=body,
                button_label=button_label, button_url=button_url, below_button_text=below_button_text,
                editable=editable, category=category,
            ))
        await db.commit()
        rows = (await db.execute(
            select(NotificationTemplate).where(NotificationTemplate.org_id == org_id).order_by(NotificationTemplate.created_at, NotificationTemplate.name)
        )).scalars().all()
    return list(rows)


async def list_rules(db: AsyncSession, org_id: uuid.UUID) -> list[ReminderRule]:
    q = select(ReminderRule).where(ReminderRule.org_id == org_id).order_by(ReminderRule.created_at, ReminderRule.id)
    rows = (await db.execute(q)).scalars().all()
    if not rows:
        for trigger, days, channels, enabled in DEFAULT_RULES:
            db.add(ReminderRule(org_id=org_id, trigger=trigger, days=days, channels=channels, enabled=enabled))
        await db.commit()
        rows = (await db.execute(q)).scalars().all()
    return list(rows)


CALENDAR_TRIGGERS = ("on_date", "weekly", "monthly")


def _days_in_month(year: int, month: int) -> int:
    if month == 12:
        return (date(year + 1, 1, 1) - date(year, 12, 1)).days
    return (date(year, month + 1, 1) - date(year, month, 1)).days


def compute_next_fire(rule: ReminderRule, after: datetime, tz_name: str = "UTC") -> datetime | None:
    """The next UTC instant >= `after` that `rule` is due to fire, or
    None if it's not a calendar-based rule, is missing the field it
    needs (no fire_date on an on_date rule, no days_of_week on a weekly
    one, ...), or its recursion has already ended (past end_date, or a
    one-time on_date rule whose date has passed).

    `after` is "now" when first creating/editing a rule (find the next
    upcoming occurrence), and "last_fired_at + 1 minute" when called
    again right after a fire (find the occurrence strictly after the
    one that just went out) — see fire_rule.

    weekly/monthly's "every N weeks/months" cadence is anchored to the
    rule's own created_at (week/month 0) — day-by-day (weekly) or
    month-by-month (monthly) scan is simplest to get right for every
    interval/day-of-week/day-of-month combination rather than a closed-
    form formula, and this only ever runs on create/update/fire, never
    on a request's hot path, so the cost doesn't matter."""
    try:
        tz = ZoneInfo(tz_name or "UTC")
    except Exception:
        tz = timezone.utc
    hour, _, minute = rule.fire_time.partition(":")
    hour, minute = int(hour or 9), int(minute or 0)
    after_local = after.astimezone(tz)
    interval = max(1, rule.interval)

    if rule.trigger == "on_date":
        if rule.fire_date is None:
            return None
        candidate = datetime(rule.fire_date.year, rule.fire_date.month, rule.fire_date.day, hour, minute, tzinfo=tz)
        return candidate.astimezone(timezone.utc) if candidate >= after_local else None

    if rule.trigger == "weekly":
        if not rule.days_of_week:
            return None
        anchor = rule.created_at.astimezone(tz).date() - timedelta(days=rule.created_at.astimezone(tz).date().weekday())
        for offset in range(0, 366 * 2):  # scan up to 2 years ahead
            candidate_date = after_local.date() + timedelta(days=offset)
            if candidate_date.weekday() not in rule.days_of_week:
                continue
            week_start = candidate_date - timedelta(days=candidate_date.weekday())
            if ((week_start - anchor).days // 7) % interval != 0:
                continue
            if rule.end_date and candidate_date > rule.end_date:
                return None
            candidate = datetime(candidate_date.year, candidate_date.month, candidate_date.day, hour, minute, tzinfo=tz)
            if candidate >= after_local:
                return candidate.astimezone(timezone.utc)
        return None

    if rule.trigger == "monthly":
        if not rule.day_of_month:
            return None
        anchor_ym = rule.created_at.astimezone(tz).date()
        anchor_index = anchor_ym.year * 12 + (anchor_ym.month - 1)
        start_ym = after_local.date()
        start_index = start_ym.year * 12 + (start_ym.month - 1)
        for offset in range(0, 12 * 10):  # scan up to 10 years ahead
            month_index = start_index + offset
            if (month_index - anchor_index) % interval != 0:
                continue
            year, month = divmod(month_index, 12)
            month += 1
            day = min(rule.day_of_month, _days_in_month(year, month))
            candidate_date = date(year, month, day)
            if rule.end_date and candidate_date > rule.end_date:
                return None
            candidate = datetime(year, month, day, hour, minute, tzinfo=tz)
            if candidate >= after_local:
                return candidate.astimezone(timezone.utc)
        return None

    return None


async def recipients_for_rule(db: AsyncSession, rule: ReminderRule) -> list[User]:
    """Who a calendar-based rule's email actually goes to: either every
    active user in the org (target_scope="all" — "sabhi created user"),
    or only the learners enrolled in one specific course (direct +
    team assignment, same resolution course_service.list_enrolled
    uses) when target_scope="course"."""
    if rule.target_scope == "course" and rule.course_id is not None:
        course = await db.get(Course, rule.course_id)
        if course is None or course.org_id != rule.org_id:
            return []
        rows = (await db.execute(
            select(User).where(User.org_id == rule.org_id, User.status == UserStatus.ACTIVE)
        )).scalars().all()
        assigned_users = set(course.assigned_user_ids or [])
        assigned_teams = set(course.assigned_team_ids or [])
        return [u for u in rows if u.id in assigned_users or (u.team_id is not None and u.team_id in assigned_teams)]
    rows = (await db.execute(
        select(User).where(User.org_id == rule.org_id, User.status == UserStatus.ACTIVE)
    )).scalars().all()
    return list(rows)


async def fire_rule(db: AsyncSession, rule: ReminderRule) -> int:
    """Sends rule.subject/rule.message to every current recipient (see
    recipients_for_rule), then advances the rule's own clock: a one-time
    on_date rule is disabled (it only ever fires once); weekly/monthly
    get next_fire_at recomputed to the occurrence strictly after this
    one, or cleared (and the rule disabled) once end_date/the scan
    window is behind it. Every send attempt is still logged via the
    normal EmailLog path (send_email_if_configured), so Sent mail log
    shows these the same as any other transactional mail. Only the
    "email" channel is actually delivered — "inapp"/"push" are recorded
    preferences only, same as for before_due/on_due/overdue; no in-app
    notification inbox exists in this codebase yet for either."""
    sent = 0
    if "email" in (rule.channels or []):
        smtp_row = await get_smtp(db, rule.org_id)
        limit = smtp_row.rate_limit_per_hour
        recipients = await recipients_for_rule(db, rule)
        for user in recipients:
            if limit > 0 and await count_emails_sent_last_hour(db, rule.org_id) >= limit:
                # Large mailings wait their turn — the remaining recipients
                # just get picked up on this rule's next scheduled fire
                # instead of blowing past the org's own rate cap. A
                # single transactional send (password reset, sign-in code)
                # never goes through this loop, so it's never throttled.
                logger.info("Reminder rule %s hit its org's %s/hour rate limit — %d of %d recipients left for next time", rule.id, limit, len(recipients) - sent, len(recipients))
                break
            if await send_email_if_configured(db, rule.org_id, user.email, rule.subject, rule.message, to_name=user.full_name, kind="Reminder"):
                sent += 1
    now = datetime.now(timezone.utc)
    rule.last_fired_at = now
    if rule.trigger == "on_date":
        rule.next_fire_at = None
        rule.enabled = False
    else:
        org = await db.get(Org, rule.org_id)
        tz_name = org.timezone if org else "UTC"
        next_at = compute_next_fire(rule, now + timedelta(minutes=1), tz_name)
        rule.next_fire_at = next_at
        if next_at is None:
            rule.enabled = False
    await db.commit()
    return sent


async def tick(db: AsyncSession) -> int:
    """Called on a fixed interval by the in-process scheduler (see
    main.py's startup hook) — fires every due calendar-based rule
    across every org in one pass. Deliberately a single global query
    (ReminderRule has no reason to be scoped per-org for this) rather
    than per-org dispatch, since there's no separate worker process in
    this deployment to split the work across."""
    now = datetime.now(timezone.utc)
    due = (await db.execute(
        select(ReminderRule).where(
            ReminderRule.enabled.is_(True), ReminderRule.trigger.in_(CALENDAR_TRIGGERS),
            ReminderRule.next_fire_at.is_not(None), ReminderRule.next_fire_at <= now,
        )
    )).scalars().all()
    fired = 0
    for rule in due:
        try:
            await fire_rule(db, rule)
            fired += 1
        except Exception:
            logger.exception("Reminder rule %s failed to fire", rule.id)
    return fired


async def recompute_next_fire(db: AsyncSession, rule: ReminderRule) -> None:
    """Called right after a calendar-based rule is created/edited/
    enabled — (re)derives next_fire_at from scratch (as of now), so a
    freshly-saved rule's schedule reflects whatever was just changed
    instead of whatever an earlier save had computed."""
    if rule.trigger not in CALENDAR_TRIGGERS:
        rule.next_fire_at = None
        return
    if not rule.enabled:
        rule.next_fire_at = None
        return
    org = await db.get(Org, rule.org_id)
    tz_name = org.timezone if org else "UTC"
    rule.next_fire_at = compute_next_fire(rule, datetime.now(timezone.utc), tz_name)


async def get_owned(db: AsyncSession, model, obj_id: uuid.UUID, org_id: uuid.UUID):
    obj = await db.get(model, obj_id)
    if obj is None or obj.org_id != org_id:
        raise HTTPException(status_code=404, detail="Not found")
    return obj


async def get_smtp(db: AsyncSession, org_id: uuid.UUID) -> OrgSmtpSettings:
    row = await db.get(OrgSmtpSettings, org_id)
    if row is None:
        row = OrgSmtpSettings(org_id=org_id)
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


def smtp_out(row: OrgSmtpSettings) -> SmtpOut:
    return SmtpOut(
        use_custom=row.use_custom, host=row.host, port=row.port, encryption=row.encryption,
        username=row.username, has_password=bool(row.password), from_name=row.from_name, from_email=row.from_email,
        rate_limit_per_hour=row.rate_limit_per_hour, fallback_status=row.fallback_status,
    )


async def look_settings_out(db: AsyncSession, org_id: uuid.UUID) -> LookSettingsOut:
    row = await get_smtp(db, org_id)
    org, logo_url = await _org_branding(db, org_id)
    return LookSettingsOut(
        email_look=row.email_look, closing_lines=row.closing_lines,
        brand_color=org.brand_color if org else "#14142B", logo_url=logo_url,
    )


async def save_look_settings(db: AsyncSession, org_id: uuid.UUID, body: LookSettingsIn) -> LookSettingsOut:
    row = await get_smtp(db, org_id)
    row.email_look = body.email_look
    row.closing_lines = body.closing_lines
    await db.commit()
    await db.refresh(row)
    return await look_settings_out(db, org_id)


async def save_smtp(db: AsyncSession, org_id: uuid.UUID, body: SmtpIn) -> OrgSmtpSettings:
    row = await get_smtp(db, org_id)
    row.use_custom = body.use_custom
    row.host = body.host.strip()
    row.port = body.port
    row.encryption = body.encryption
    row.username = body.username.strip()
    row.rate_limit_per_hour = body.rate_limit_per_hour
    if body.password:  # blank = keep existing
        row.password = body.password
    row.from_name = body.from_name.strip()
    row.from_email = body.from_email.strip()
    await db.commit()
    await db.refresh(row)
    return row


def _connect(row, encryption: str) -> smtplib.SMTP:
    """Just the connection/handshake — no login, no send. Kept separate
    from _send_blocking so the SSL<->STARTTLS protocol-mismatch retry only
    ever re-does the handshake, never a login that's already in flight
    (see _send_blocking's comment on why that distinction matters)."""
    ctx = ssl.create_default_context()
    if encryption == "SSL":
        return smtplib.SMTP_SSL(row.host, row.port, timeout=10, context=ctx)
    server = smtplib.SMTP(row.host, row.port, timeout=10)
    if encryption == "TLS":
        server.starttls(context=ctx)
    return server


def _send_blocking(
    row, to_addr: str, subject: str, body: str,
    attachment: tuple[str, str, bytes] | None = None, html_body: str | None = None,
) -> None:
    """attachment, when given, is (filename, mime_type e.g. "application/pdf",
    raw bytes) — used by the invoice-email path below. Every other caller
    passes None and gets the original plain-text-only behaviour.
    html_body, when given, is sent alongside `body` as a multipart/
    alternative (an email client with no/poor HTML support still gets the
    plain-text `body`) — this is the org's chosen "Look" rendering (see
    render_email_html); callers that don't have branding to apply
    (nothing in notification_service does automatic sends outside those
    two paths) just pass None and stay plain-text-only, exactly as before."""
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{row.from_name} <{row.from_email}>" if row.from_name else row.from_email
    msg["To"] = to_addr
    msg.set_content(body)
    if html_body is not None:
        msg.add_alternative(html_body, subtype="html")
    if attachment is not None:
        filename, mime_type, data = attachment
        maintype, _, subtype = mime_type.partition("/")
        msg.add_attachment(data, maintype=maintype, subtype=subtype or "octet-stream", filename=filename)

    try:
        server = _connect(row, row.encryption)
    except smtplib.SMTPServerDisconnected:
        # Very common misconfiguration: a provider's port only speaks
        # implicit SSL (e.g. 465) while the saved setting is TLS/STARTTLS
        # (or vice versa — some providers' "587" is implicit-SSL-only).
        # The server slams the connection shut immediately on the wrong
        # handshake, which is exactly this exception. The port number is a
        # much more reliable signal than the saved dropdown, so retry once
        # with the other protocol before giving up.
        fallback = "SSL" if row.encryption != "SSL" else "TLS"
        server = _connect(row, fallback)

    with server:
        if row.username:
            try:
                server.login(row.username, row.password)
            except smtplib.SMTPServerDisconnected as exc:
                # Not a protocol mismatch — the connection was already
                # live. Some providers (Gmail in particular) silently
                # drop the connection the moment they reject one AUTH
                # attempt, rather than replying with a clean error;
                # smtplib's own PLAIN→LOGIN fallback then tries the next
                # mechanism on that now-dead socket and raises this
                # generic disconnection, burying the real "bad
                # credentials" reason. Surface it as what it almost
                # always actually is, instead of retrying the protocol
                # (which would just reproduce the same confusing error).
                raise RuntimeError(
                    "Login rejected and the connection was closed - double-check the username/password "
                    "(Gmail and several other providers need an App Password with 2-Step Verification on, "
                    "not the account's normal login password)"
                ) from exc
        server.send_message(msg)


async def send_test_email(row: OrgSmtpSettings, to_addr: str) -> tuple[bool, str]:
    if not row.host or not row.from_email:
        return False, "Couldn't connect — check host and credentials."
    try:
        await asyncio.to_thread(
            _send_blocking, row, to_addr,
            "Riosmart LMS — SMTP test", "This is a test email confirming your organization's SMTP settings work.",
        )
        return True, f"Test email sent successfully to {to_addr}."
    except Exception as exc:  # surface any connect/auth failure as a clean message
        return False, f"Couldn't connect — check host and credentials. ({type(exc).__name__}: {exc})"


async def get_smtp_status(db: AsyncSession, org_id: uuid.UUID) -> SmtpStatusOut:
    """The "Is it running?" tab — a quick connectivity check (connect +
    handshake only, no send) plus the most recent real send's own
    outcome, so an admin can tell "is mail actually going out" without
    reading the full log."""
    row, source, why = await resolve_send_source(db, org_id)
    smtp_row = await get_smtp(db, org_id)
    sent_last_hour = await count_emails_sent_last_hour(db, org_id)
    last_log = (await db.execute(
        select(EmailLog).where(EmailLog.org_id == org_id).order_by(EmailLog.created_at.desc()).limit(1)
    )).scalar_one_or_none()
    if row is None:
        return SmtpStatusOut(
            configured="none", connect_ok=None, detail=why, last_sent_at=last_log.created_at if last_log else None,
            last_error=last_log.detail if last_log and last_log.status == "failed" else None,
            sent_last_hour=sent_last_hour, rate_limit_per_hour=smtp_row.rate_limit_per_hour,
        )
    try:
        server = await asyncio.to_thread(_connect, row, row.encryption)
        await asyncio.to_thread(server.quit)
        connect_ok, detail = True, "Connected successfully."
    except Exception as exc:
        connect_ok, detail = False, f"Couldn't connect — check host and credentials. ({type(exc).__name__}: {exc})"
    return SmtpStatusOut(
        configured=source, connect_ok=connect_ok, detail=detail,
        last_sent_at=last_log.created_at if last_log else None,
        last_error=last_log.detail if last_log and last_log.status == "failed" else None,
        sent_last_hour=sent_last_hour, rate_limit_per_hour=smtp_row.rate_limit_per_hour,
    )


async def resolve_send_source(db: AsyncSession, org_id: uuid.UUID) -> tuple[object | None, str, str]:
    """3-tier resolution: an org's own SMTP wins if it's turned on and
    filled in; otherwise, only once a Super Admin has explicitly approved
    that org's request, fall back to the platform's shared SMTP; otherwise
    there's nowhere to send. Returns (row, "org"|"platform"|"none", why) —
    `why` is only meaningful when row is None, and says exactly which of
    the three tiers was missing/incomplete so a skipped send is self-
    diagnosable without reading the database directly."""
    org_row = await get_smtp(db, org_id)
    if org_row.use_custom:
        if org_row.host and org_row.from_email:
            return org_row, "org", ""
        return None, "none", "\"Use our own SMTP server\" is on but host or From-email is blank — finish and save that form"
    if org_row.fallback_status != "approved":
        label = {"none": "hasn't requested platform-SMTP access", "requested": "platform-SMTP request is still pending approval", "denied": "platform-SMTP request was denied"}
        return None, "none", f"This org {label.get(org_row.fallback_status, 'has no SMTP configured')}"
    plat_row = await get_platform_smtp(db)
    if plat_row.host and plat_row.from_email:
        return plat_row, "platform", ""
    return None, "none", "Platform-SMTP fallback is approved, but the Super Admin hasn't filled in the platform's own SMTP host/From-email yet (Platform Settings ▸ Email & Notifications)"


async def log_email(
    db: AsyncSession, org_id: uuid.UUID, to_addr: str, subject: str, source: str, status: str, detail: str = "",
    to_name: str = "", kind: str = "",
) -> None:
    """Records one row in the "who got mailed what, when" audit trail
    (Notifications ▸ Sent mail log for an org; Platform Settings' cross-
    org view for a Super Admin). Commits on its own so a logging failure
    (or the caller's own transaction state) never affects the send path
    itself — this always runs after the send attempt is already decided.
    to_name/kind are both best-effort (default "") — not every call site
    has a recipient name or a short "what this was" label in scope."""
    db.add(EmailLog(
        org_id=org_id, to_addr=to_addr, to_name=to_name[:200], subject=subject, kind=kind[:60],
        source=source, status=status, detail=detail[:300],
    ))
    await db.commit()


async def count_emails_sent_last_hour(db: AsyncSession, org_id: uuid.UUID) -> int:
    since = datetime.now(timezone.utc) - timedelta(hours=1)
    return (await db.execute(
        select(func.count()).select_from(EmailLog).where(
            EmailLog.org_id == org_id, EmailLog.status == "sent", EmailLog.created_at >= since,
        )
    )).scalar_one()


async def list_email_log(db: AsyncSession, org_id: uuid.UUID, limit: int = 50) -> list[EmailLog]:
    rows = (await db.execute(
        select(EmailLog).where(EmailLog.org_id == org_id).order_by(EmailLog.created_at.desc()).limit(limit)
    )).scalars().all()
    return list(rows)


#: Allowed page sizes for the Email log page's rows-per-page picker —
#: same set as the Audit Log page, for a consistent picker everywhere.
EMAIL_LOG_PAGE_SIZES = (10, 50, 100, 500)
EMAIL_LOG_EXPORT_LIMIT = 10_000


def _email_log_filtered_stmt(
    org_id: uuid.UUID, *, status: str | None, search: str | None,
    date_from: datetime | None, date_to: datetime | None,
):
    stmt = select(EmailLog).where(EmailLog.org_id == org_id)
    if status:
        stmt = stmt.where(EmailLog.status == status)
    if search:
        like = f"%{search}%"
        stmt = stmt.where(or_(
            EmailLog.to_addr.ilike(like), EmailLog.to_name.ilike(like),
            EmailLog.subject.ilike(like), EmailLog.kind.ilike(like),
        ))
    if date_from is not None:
        stmt = stmt.where(EmailLog.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(EmailLog.created_at <= date_to)
    return stmt


async def list_email_log_page(
    db: AsyncSession, org_id: uuid.UUID, *, page: int = 1, page_size: int = 10,
    status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
) -> tuple[list[EmailLog], int, int, int, int]:
    """Newest first, one page at a time — mirrors audit_log_service.
    list_audit_log_page exactly (see that docstring). Also returns the
    org's all-time sent/failed/skipped counts (unfiltered by page, but
    DO respect the search/status/date filters) for the page's "X sent, Y
    failed, Z not sent" summary line."""
    if page_size not in EMAIL_LOG_PAGE_SIZES:
        page_size = EMAIL_LOG_PAGE_SIZES[0]
    base = _email_log_filtered_stmt(org_id, status=status, search=search, date_from=date_from, date_to=date_to)
    total = (await db.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
    rows = (await db.execute(
        base.order_by(EmailLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )).scalars().all()
    counts_subq = _email_log_filtered_stmt(org_id, status=None, search=search, date_from=date_from, date_to=date_to).subquery()
    count_rows = (await db.execute(
        select(counts_subq.c.status, func.count()).group_by(counts_subq.c.status)
    )).all()
    counts = {status_val: n for status_val, n in count_rows}
    return list(rows), total, counts.get("sent", 0), counts.get("failed", 0), counts.get("skipped", 0)


async def list_email_log_for_export(
    db: AsyncSession, org_id: uuid.UUID, *, status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
) -> list[EmailLog]:
    stmt = _email_log_filtered_stmt(org_id, status=status, search=search, date_from=date_from, date_to=date_to)
    rows = (await db.execute(stmt.order_by(EmailLog.created_at.desc()).limit(EMAIL_LOG_EXPORT_LIMIT))).scalars().all()
    return list(rows)


async def bulk_delete_email_log(db: AsyncSession, org_id: uuid.UUID, ids: list[uuid.UUID]) -> int:
    result = await db.execute(delete(EmailLog).where(EmailLog.org_id == org_id, EmailLog.id.in_(ids)))
    await db.commit()
    return result.rowcount or 0


async def list_platform_email_log(db: AsyncSession, limit: int = 200) -> list[tuple[EmailLog, str]]:
    rows = (await db.execute(
        select(EmailLog, Org.name)
        .join(Org, Org.id == EmailLog.org_id)
        .order_by(EmailLog.created_at.desc())
        .limit(limit)
    )).all()
    return [(log, org_name) for log, org_name in rows]


async def _branded_html_for_org(db: AsyncSession, org_id: uuid.UUID, body: str) -> str | None:
    """Best-effort HTML version of a plain-text send, in this org's own
    chosen Look — used by every generic send path below so password
    resets, invites, reminders, invoices and bulk-import summaries all
    pick up the org's branding automatically, not just template previews.
    Returns None (plain-text-only, exactly the old behaviour) if
    anything about the org/its settings can't be loaded, rather than
    failing the send over a cosmetic step."""
    try:
        org, logo_url = await _org_branding(db, org_id)
        if org is None:
            return None
        smtp_row = await get_smtp(db, org_id)
        return render_email_html(
            look=smtp_row.email_look, brand_color=org.brand_color, brand_name=org.name, logo_url=logo_url,
            greeting="", body_text=body, closing_lines=smtp_row.closing_lines,
        )
    except Exception:
        logger.exception("Couldn't render branded HTML for org %s — falling back to plain text", org_id)
        return None


async def send_email_if_configured(
    db: AsyncSession, org_id: uuid.UUID, to_addr: str, subject: str, body: str,
    to_name: str = "", kind: str = "",
) -> bool:
    """Best-effort send for transactional mail (password resets, etc.) that
    isn't itself the thing the caller is testing — unlike send_test_email,
    this never raises or reports a reason back to the caller, since the
    caller (e.g. forgot_password) must behave identically whether or not
    the email actually went out (no email-enumeration signal). Returns
    whether a send was even attempted, purely so the caller can log a
    dev-mode fallback when it wasn't. Resolves through the org's own SMTP
    first, then the platform's shared SMTP if that org has been approved
    to use it (see resolve_send_source); does nothing if neither applies.
    Every attempt — sent, failed, or skipped — is recorded (see
    list_email_log / list_platform_email_log) regardless of outcome.
    to_name/kind are optional, best-effort tags for the Email log's To/
    Email columns — see log_email's docstring."""
    row, source, why = await resolve_send_source(db, org_id)
    if row is None:
        await log_email(db, org_id, to_addr, subject, "none", "skipped", why, to_name=to_name, kind=kind)
        return False
    html_body = await _branded_html_for_org(db, org_id, body)
    try:
        await asyncio.to_thread(_send_blocking, row, to_addr, subject, body, None, html_body)
    except Exception as exc:
        await log_email(db, org_id, to_addr, subject, source, "failed", f"{type(exc).__name__}: {exc}", to_name=to_name, kind=kind)
        return True  # best-effort — see docstring: caller still treats this as "attempted"
    await log_email(db, org_id, to_addr, subject, source, "sent", to_name=to_name, kind=kind)
    return True


async def send_email_with_attachment_if_configured(
    db: AsyncSession, org_id: uuid.UUID, to_addr: str, subject: str, body: str,
    attachment_filename: str, attachment_bytes: bytes, attachment_mimetype: str = "application/pdf",
    to_name: str = "", kind: str = "",
) -> bool:
    """Same best-effort/3-tier resolution as send_email_if_configured
    (see that docstring) — only difference is the message carries one
    file attachment. Used for emailing a payment's invoice PDF the
    moment it's confirmed (billing.py's _activate_from_payment)."""
    row, source, why = await resolve_send_source(db, org_id)
    if row is None:
        await log_email(db, org_id, to_addr, subject, "none", "skipped", why, to_name=to_name, kind=kind)
        return False
    html_body = await _branded_html_for_org(db, org_id, body)
    try:
        await asyncio.to_thread(
            _send_blocking, row, to_addr, subject, body,
            (attachment_filename, attachment_mimetype, attachment_bytes), html_body,
        )
    except Exception as exc:
        await log_email(db, org_id, to_addr, subject, source, "failed", f"{type(exc).__name__}: {exc}", to_name=to_name, kind=kind)
        return True
    await log_email(db, org_id, to_addr, subject, source, "sent", to_name=to_name, kind=kind)
    return True


# ---------- Platform SMTP (Super Admin's shared/fallback mail server) ----------
async def get_platform_smtp(db: AsyncSession) -> PlatformSmtpSettings:
    row = await db.get(PlatformSmtpSettings, SINGLETON_ID)
    if row is None:
        row = PlatformSmtpSettings(id=SINGLETON_ID)
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


def platform_smtp_out(row: PlatformSmtpSettings) -> PlatformSmtpOut:
    return PlatformSmtpOut(
        host=row.host, port=row.port, encryption=row.encryption, username=row.username,
        has_password=bool(row.password), from_name=row.from_name, from_email=row.from_email,
    )


async def save_platform_smtp(db: AsyncSession, body: PlatformSmtpIn) -> PlatformSmtpSettings:
    row = await get_platform_smtp(db)
    row.host = body.host.strip()
    row.port = body.port
    row.encryption = body.encryption
    row.username = body.username.strip()
    if body.password:  # blank = keep existing
        row.password = body.password
    row.from_name = body.from_name.strip()
    row.from_email = body.from_email.strip()
    await db.commit()
    await db.refresh(row)
    return row


# ---------- Org ▸ platform-SMTP fallback request/approval ----------
async def request_platform_fallback(db: AsyncSession, org_id: uuid.UUID) -> OrgSmtpSettings:
    row = await get_smtp(db, org_id)
    if row.fallback_status == "approved":
        return row  # already granted — nothing to (re-)request
    row.fallback_status = "requested"
    row.fallback_requested_at = datetime.now(timezone.utc)
    row.fallback_decided_at = None
    await db.commit()
    await db.refresh(row)
    return row


async def list_fallback_requests(db: AsyncSession) -> list[OrgFallbackRequestOut]:
    rows = (await db.execute(
        select(OrgSmtpSettings, Org.name)
        .join(Org, Org.id == OrgSmtpSettings.org_id)
        .where(OrgSmtpSettings.fallback_status != "none")
        .order_by(OrgSmtpSettings.fallback_requested_at.desc())
    )).all()
    return [
        OrgFallbackRequestOut(
            org_id=smtp.org_id, org_name=org_name, status=smtp.fallback_status,
            requested_at=smtp.fallback_requested_at, decided_at=smtp.fallback_decided_at,
        )
        for smtp, org_name in rows
    ]


async def decide_fallback_request(db: AsyncSession, org_id: uuid.UUID, approve: bool) -> OrgSmtpSettings:
    row = await get_smtp(db, org_id)
    if row.fallback_status not in ("requested", "approved", "denied"):
        raise HTTPException(status_code=400, detail="This org hasn't requested platform-SMTP access")
    row.fallback_status = "approved" if approve else "denied"
    row.fallback_decided_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(row)
    return row
