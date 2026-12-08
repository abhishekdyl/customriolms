import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core import tenancy
from app.core.database import get_db
from app.models.landing_page import LandingPageSection
from app.models.org import Org
from app.models.user import User
from app.schemas.landing_page import (
    LandingPageEnabledIn,
    LandingPageOut,
    LandingPageSectionIn,
    LandingPageSectionOut,
    LandingPageSectionReorderIn,
    LandingPageSectionUpdateIn,
    PublicLandingPageOut,
)
from app.services import storage_service
from app.services.landing_page_service import MAX_SECTIONS_PER_ORG, resolve_image_urls, sanitize_html_fields

router = APIRouter(prefix="/api/v1", tags=["landing-page"])

org_admin_only = [Depends(require_capability("org_settings.manage"))]


def _section_out(section: LandingPageSection) -> LandingPageSectionOut:
    return LandingPageSectionOut(
        id=str(section.id), type=section.type.value, position=section.position,
        data=resolve_image_urls(section.data),
    )


async def _ordered_sections(db: AsyncSession, org_id: uuid.UUID) -> list[LandingPageSection]:
    result = await db.execute(
        select(LandingPageSection).where(LandingPageSection.org_id == org_id).order_by(LandingPageSection.position)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------- admin

@router.get("/orgs/me/landing-page", response_model=LandingPageOut, dependencies=org_admin_only)
async def get_my_landing_page(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    org = (await db.execute(select(Org).where(Org.id == current_user.org_id))).scalar_one()
    sections = await _ordered_sections(db, org.id)
    return LandingPageOut(enabled=org.landing_page_enabled, sections=[_section_out(s) for s in sections])


@router.patch("/orgs/me/landing-page", response_model=LandingPageOut, dependencies=org_admin_only)
async def set_landing_page_enabled(
    body: LandingPageEnabledIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """The one on/off switch — Org Settings' "Landing page" toggle. Turning
    it on doesn't require any sections to exist yet (an empty page is the
    Org Admin's own problem to notice and fix, not something worth a 409
    here); turning it off just makes /{org_slug} fall back to /login."""
    org = (await db.execute(select(Org).where(Org.id == current_user.org_id))).scalar_one()
    org.landing_page_enabled = body.enabled
    await db.commit()
    sections = await _ordered_sections(db, org.id)
    return LandingPageOut(enabled=org.landing_page_enabled, sections=[_section_out(s) for s in sections])


@router.post("/orgs/me/landing-page/sections", response_model=LandingPageSectionOut, dependencies=org_admin_only)
async def add_landing_page_section(
    body: LandingPageSectionIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    count = (await db.execute(
        select(LandingPageSection).where(LandingPageSection.org_id == current_user.org_id)
    )).scalars().all()
    if len(count) >= MAX_SECTIONS_PER_ORG:
        raise HTTPException(status_code=409, detail=f"A landing page can have at most {MAX_SECTIONS_PER_ORG} sections")

    next_position = (max((s.position for s in count), default=-1)) + 1
    section = LandingPageSection(
        org_id=current_user.org_id, type=body.type, position=next_position, data=sanitize_html_fields(body.data),
    )
    db.add(section)
    await db.commit()
    await db.refresh(section)
    return _section_out(section)


@router.patch("/orgs/me/landing-page/sections/{section_id}", response_model=LandingPageSectionOut, dependencies=org_admin_only)
async def update_landing_page_section(
    section_id: str, body: LandingPageSectionUpdateIn,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    section = (await db.execute(
        select(LandingPageSection).where(LandingPageSection.id == section_id, LandingPageSection.org_id == current_user.org_id)
    )).scalar_one_or_none()
    if section is None:
        raise HTTPException(status_code=404, detail="Section not found")
    section.data = sanitize_html_fields(body.data)
    await db.commit()
    await db.refresh(section)
    return _section_out(section)


@router.delete("/orgs/me/landing-page/sections/{section_id}", status_code=204, dependencies=org_admin_only)
async def delete_landing_page_section(
    section_id: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        delete(LandingPageSection).where(LandingPageSection.id == section_id, LandingPageSection.org_id == current_user.org_id)
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Section not found")
    await db.commit()


@router.post("/orgs/me/landing-page/sections/reorder", response_model=LandingPageOut, dependencies=org_admin_only)
async def reorder_landing_page_sections(
    body: LandingPageSectionReorderIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Drag-and-drop reorder: the builder sends every section id for this
    org in its new top-to-bottom order in one go. Rejects anything that
    isn't exactly a reshuffle of the current set — a ghost id, a missing
    one, or a section id from a different org would otherwise silently
    desync the builder's own list from what's actually stored."""
    existing = await _ordered_sections(db, current_user.org_id)
    existing_ids = {str(s.id) for s in existing}
    if set(body.ordered_ids) != existing_ids:
        raise HTTPException(status_code=400, detail="ordered_ids must contain exactly this org's current section ids")

    for position, section_id in enumerate(body.ordered_ids):
        await db.execute(
            update(LandingPageSection)
            .where(LandingPageSection.id == section_id, LandingPageSection.org_id == current_user.org_id)
            .values(position=position)
        )
    await db.commit()
    sections = await _ordered_sections(db, current_user.org_id)
    org = (await db.execute(select(Org).where(Org.id == current_user.org_id))).scalar_one()
    return LandingPageOut(enabled=org.landing_page_enabled, sections=[_section_out(s) for s in sections])


@router.post("/orgs/me/landing-page/images", dependencies=org_admin_only)
async def upload_landing_page_image(
    file: UploadFile = File(...), db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """A section's data can hold any number of images (a gallery, a team
    roster, a testimonial's avatar...) — unlike an org's one logo slot,
    each upload here gets its OWN fresh itemid so re-uploading one image
    never clobbers another section's. The builder drops the returned
    `key` into whatever "..._key" field the section needs; `url` is just
    for immediately previewing what was uploaded, same value
    resolve_image_urls would hand back on the next read."""
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    storage_service.validate_image_upload(file, size)
    record = await storage_service.store_file(
        db, file, org_id=current_user.org_id, component="landing_page", filearea="image",
        itemid=uuid.uuid4(), user=current_user,
    )
    await db.commit()
    key = storage_service.file_key(record)
    return {"key": key, "url": storage_service.presigned_get_url(key)}


@router.post("/orgs/me/landing-page/videos", dependencies=org_admin_only)
async def upload_landing_page_video(
    file: UploadFile = File(...), db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """Same per-upload-fresh-key pattern as upload_landing_page_image
    above, for the Video section's own uploaded file (as opposed to a
    pasted YouTube/HLS/embed URL) — the builder drops the returned `key`
    into the section's `video_key` field, which resolve_image_urls then
    keeps resolved to a fresh `video_url` on every read, same as any
    other "..._key" field. Same size/type rules as a course's "watch"
    module video (validate_video_upload)."""
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    storage_service.validate_video_upload(file, size)
    record = await storage_service.store_file(
        db, file, org_id=current_user.org_id, component="landing_page", filearea="video",
        itemid=uuid.uuid4(), user=current_user,
    )
    await db.commit()
    key = storage_service.file_key(record)
    return {"key": key, "url": storage_service.presigned_get_url(key)}


# --------------------------------------------------------------- public

@router.get("/landing-pages/{org_slug}", response_model=PublicLandingPageOut)
async def get_public_landing_page(org_slug: str, db: AsyncSession = Depends(get_db)):
    """No auth — this is what /{org_slug} in the frontend fetches to
    render the public page. 404s (rather than returning enabled=false)
    whenever there's nothing to show, so the frontend's one fallback
    (redirect to /login) covers every case: unknown org, landing page
    switched off, or an org that never built one."""
    org = (await db.execute(select(Org).where(Org.slug == org_slug))).scalar_one_or_none()
    if org is None or not org.landing_page_enabled:
        raise HTTPException(status_code=404, detail="No landing page here")
    # Schema-per-tenant: this is the one authenticated-free entry point
    # that reaches a per-tenant table (landing_page_sections) — every
    # other route gets this via app.api.deps._validate_token, which this
    # route never goes through (there's no logged-in user here at all).
    await tenancy.set_tenant_schema_for_org(db, org)
    sections = await _ordered_sections(db, org.id)
    return PublicLandingPageOut(
        org_name=org.name,
        org_logo_url=storage_service.presigned_get_url(org.logo_key) if org.logo_key else None,
        sections=[_section_out(s) for s in sections],
    )
