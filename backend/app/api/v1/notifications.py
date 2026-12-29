import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import datetime

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.course import Course
from app.models.notification import NotificationTemplate, ReminderRule
from app.models.user import User
from app.schemas.notification import (
    EmailLogBulkDeleteRequest, EmailLogBulkDeleteResponse, EmailLogOut, EmailLogPage,
    LookSettingsIn, LookSettingsOut, RuleIn, RuleOut, SmtpIn, SmtpOut, SmtpStatusOut, SmtpTestIn, SmtpTestResult,
    TemplateIn, TemplateOut, TemplatePreviewIn, TemplatePreviewOut,
    WhatsAppLogBulkDeleteRequest, WhatsAppLogBulkDeleteResponse, WhatsAppLogOut, WhatsAppLogPage,
    WhatsAppSettingsIn, WhatsAppSettingsOut, WhatsAppTemplateIn, WhatsAppTemplateOut, WhatsAppTestResult,
)
from app.services import notification_service as svc
from app.services import whatsapp_service as wa_svc

router = APIRouter(
    prefix="/api/v1/notifications", tags=["notifications"],
    dependencies=[Depends(require_capability("notifications.manage"))],
)


# ---------- Templates ----------
@router.get("/templates", response_model=list[TemplateOut])
async def list_templates(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return [svc.template_out(t) for t in await svc.list_templates(db, user.org_id)]


@router.post("/templates", response_model=TemplateOut, status_code=201)
async def create_template(body: TemplateIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    t = NotificationTemplate(org_id=user.org_id, **body.model_dump())
    db.add(t)
    await db.commit()
    await db.refresh(t)
    return svc.template_out(t)


@router.patch("/templates/{template_id}", response_model=TemplateOut)
async def update_template(template_id: uuid.UUID, body: TemplateIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    t = await svc.get_owned(db, NotificationTemplate, template_id, user.org_id)
    for k, v in body.model_dump().items():
        setattr(t, k, v)
    await db.commit()
    await db.refresh(t)
    return svc.template_out(t)


@router.post("/templates/{template_id}/preview", response_model=TemplatePreviewOut)
async def preview_template(
    template_id: uuid.UUID, body: TemplatePreviewIn,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """The editor's live preview pane — renders this template (as
    currently saved) with made-up example values, through this org's
    actual chosen Look/branding."""
    t = await svc.get_owned(db, NotificationTemplate, template_id, user.org_id)
    sample = {**svc.SAMPLE_MERGE_VALUES, **body.sample}
    html = await svc.render_template_preview(
        db, user.org_id, t, sample,
        draft_greeting=body.draft_greeting, draft_body=body.draft_body,
        draft_button_label=body.draft_button_label, draft_button_url=body.draft_button_url,
        draft_below_button_text=body.draft_below_button_text, draft_look_override=body.draft_look_override,
    )
    return TemplatePreviewOut(html=html)


@router.delete("/templates/{template_id}", status_code=204)
async def delete_template(template_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    t = await svc.get_owned(db, NotificationTemplate, template_id, user.org_id)
    if not t.editable:
        raise HTTPException(status_code=400, detail="System templates can't be deleted")
    await db.delete(t)
    await db.commit()


# ---------- Reminder rules ----------
@router.get("/rules", response_model=list[RuleOut])
async def list_rules(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await svc.list_rules(db, user.org_id)


@router.post("/rules", response_model=RuleOut, status_code=201)
async def create_rule(body: RuleIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if body.course_id is not None:
        await svc.get_owned(db, Course, body.course_id, user.org_id)  # 404s if it's not this org's course
    r = ReminderRule(org_id=user.org_id, **body.model_dump())
    db.add(r)
    await db.flush()  # assigns created_at (the anchor compute_next_fire's weekly/monthly interval math uses) before it's needed
    await svc.recompute_next_fire(db, r)
    await db.commit()
    await db.refresh(r)
    return r


@router.patch("/rules/{rule_id}", response_model=RuleOut)
async def update_rule(rule_id: uuid.UUID, body: RuleIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if body.course_id is not None:
        await svc.get_owned(db, Course, body.course_id, user.org_id)  # 404s if it's not this org's course
    r = await svc.get_owned(db, ReminderRule, rule_id, user.org_id)
    for k, v in body.model_dump().items():
        setattr(r, k, v)
    await svc.recompute_next_fire(db, r)
    await db.commit()
    await db.refresh(r)
    return r


@router.delete("/rules/{rule_id}", status_code=204)
async def delete_rule(rule_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    r = await svc.get_owned(db, ReminderRule, rule_id, user.org_id)
    await db.delete(r)
    await db.commit()


# ---------- SMTP ----------
@router.get("/smtp", response_model=SmtpOut)
async def get_smtp(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return svc.smtp_out(await svc.get_smtp(db, user.org_id))


@router.patch("/smtp", response_model=SmtpOut)
async def save_smtp(body: SmtpIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return svc.smtp_out(await svc.save_smtp(db, user.org_id, body))


@router.get("/smtp/status", response_model=SmtpStatusOut)
async def get_smtp_status(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """"Is it running?" tab — a quick connectivity check plus the most
    recent send's outcome, without sending anything new."""
    return await svc.get_smtp_status(db, user.org_id)


@router.post("/smtp/test", response_model=SmtpTestResult)
async def test_smtp(body: SmtpTestIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    to_addr = body.to_addr.strip() or user.email
    ok, detail = await svc.send_test_email(await svc.get_smtp(db, user.org_id), to_addr)
    await svc.log_email(
        db, user.org_id, to_addr, "Riosmart LMS — SMTP test", "org", "sent" if ok else "failed", detail,
        to_name=user.full_name if to_addr == user.email else "", kind="SMTP test",
    )
    return SmtpTestResult(ok=ok, detail=detail)


# ---------- Look (email layout/branding) ----------
@router.get("/look", response_model=LookSettingsOut)
async def get_look_settings(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await svc.look_settings_out(db, user.org_id)


@router.patch("/look", response_model=LookSettingsOut)
async def save_look_settings(body: LookSettingsIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await svc.save_look_settings(db, user.org_id, body)


@router.get("/smtp/log", response_model=EmailLogPage)
async def get_email_log(
    status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    page: int = 1, page_size: int = 10,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """Who got mailed what, and when — this org's own send history
    (password resets, reminders, invites, SMTP test sends), newest first,
    paginated, with the Search/Status/From/To filters."""
    rows, total, sent_count, failed_count, skipped_count = await svc.list_email_log_page(
        db, user.org_id, page=page, page_size=page_size, status=status, search=search,
        date_from=date_from, date_to=date_to,
    )
    return EmailLogPage(
        items=rows, total=total, page=page,
        page_size=page_size if page_size in svc.EMAIL_LOG_PAGE_SIZES else svc.EMAIL_LOG_PAGE_SIZES[0],
        sent_count=sent_count, failed_count=failed_count, skipped_count=skipped_count,
    )


@router.get("/smtp/log/export", response_model=list[EmailLogOut])
async def export_email_log(
    status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    return await svc.list_email_log_for_export(db, user.org_id, status=status, search=search, date_from=date_from, date_to=date_to)


@router.post("/smtp/log/bulk-delete", response_model=EmailLogBulkDeleteResponse)
async def bulk_delete_email_log(body: EmailLogBulkDeleteRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    deleted_count = await svc.bulk_delete_email_log(db, user.org_id, body.ids)
    return EmailLogBulkDeleteResponse(deleted_count=deleted_count)


@router.post("/smtp/request-platform-fallback", response_model=SmtpOut)
async def request_platform_fallback(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Org has no working SMTP of its own — ask the Super Admin for
    permission to send through the platform's shared SMTP instead. Nothing
    sends through it until that request is approved (see
    /api/v1/platform/smtp/requests on the Super Admin side)."""
    return svc.smtp_out(await svc.request_platform_fallback(db, user.org_id))


# ---------- WhatsApp ----------
@router.get("/whatsapp", response_model=WhatsAppSettingsOut)
async def get_whatsapp_settings(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return wa_svc.settings_out(await wa_svc.get_settings(db, user.org_id))


@router.patch("/whatsapp", response_model=WhatsAppSettingsOut)
async def save_whatsapp_settings(body: WhatsAppSettingsIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return wa_svc.settings_out(await wa_svc.save_settings(db, user.org_id, body))


@router.post("/whatsapp/test", response_model=WhatsAppTestResult)
async def test_whatsapp(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if not user.phone:
        raise HTTPException(status_code=400, detail="Add a phone number to your own profile first, then test.")
    ok, detail = await wa_svc.send_test_message(db, user.org_id, user.phone)
    return WhatsAppTestResult(ok=ok, detail=detail)


@router.get("/whatsapp/templates", response_model=list[WhatsAppTemplateOut])
async def list_whatsapp_templates(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await wa_svc.list_templates(db, user.org_id)


@router.patch("/whatsapp/templates", response_model=WhatsAppTemplateOut)
async def save_whatsapp_template(body: WhatsAppTemplateIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await wa_svc.save_template(db, user.org_id, body)


@router.get("/whatsapp/log", response_model=WhatsAppLogPage)
async def get_whatsapp_log(
    status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    page: int = 1, page_size: int = 10,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    """Who got WhatsApp'd what, and when — this org's own send history
    (certificates, Course Launch / Webinar broadcasts, test sends),
    newest first, paginated, with the same Search/Status/From/To filters
    as the Email log page."""
    rows, total, sent_count, failed_count, skipped_count = await wa_svc.list_whatsapp_log_page(
        db, user.org_id, page=page, page_size=page_size, status=status, search=search,
        date_from=date_from, date_to=date_to,
    )
    return WhatsAppLogPage(
        items=rows, total=total, page=page,
        page_size=page_size if page_size in wa_svc.WHATSAPP_LOG_PAGE_SIZES else wa_svc.WHATSAPP_LOG_PAGE_SIZES[0],
        sent_count=sent_count, failed_count=failed_count, skipped_count=skipped_count,
    )


@router.get("/whatsapp/log/export", response_model=list[WhatsAppLogOut])
async def export_whatsapp_log(
    status: str | None = None, search: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
):
    return await wa_svc.list_whatsapp_log_for_export(db, user.org_id, status=status, search=search, date_from=date_from, date_to=date_to)


@router.post("/whatsapp/log/bulk-delete", response_model=WhatsAppLogBulkDeleteResponse)
async def bulk_delete_whatsapp_log(body: WhatsAppLogBulkDeleteRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    deleted_count = await wa_svc.bulk_delete_whatsapp_log(db, user.org_id, body.ids)
    return WhatsAppLogBulkDeleteResponse(deleted_count=deleted_count)
