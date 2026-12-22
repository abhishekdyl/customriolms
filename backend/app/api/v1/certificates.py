import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.certificate import CertTemplate
from app.models.course import Course
from app.models.module import Module
from app.models.user import User
from app.schemas.certificate import (
    CertificateIssueRequest, CertificateOut, CertTemplateCreate, CertTemplateOut, CertTemplateUpdate,
)
from app.services.certificate_service import (
    get_certificate_or_404, get_certificate_public, get_template_or_404,
    issue_certificate, list_certificates,
)

router = APIRouter(prefix="/api/v1/certificates", tags=["certificates"])


# ---------- Templates ----------
@router.get("/templates", response_model=list[CertTemplateOut], dependencies=[Depends(require_capability("certificates.view"))])
async def list_templates(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(CertTemplate).where(CertTemplate.org_id == current_user.org_id))
    return result.scalars().all()


@router.post("/templates", response_model=CertTemplateOut, status_code=201, dependencies=[Depends(require_capability("certificates.manage"))])
async def create_template(body: CertTemplateCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    template = CertTemplate(org_id=current_user.org_id, **body.model_dump())
    db.add(template)
    await db.commit()
    await db.refresh(template)
    return template


@router.patch("/templates/{template_id}", response_model=CertTemplateOut, dependencies=[Depends(require_capability("certificates.manage"))])
async def update_template(template_id: uuid.UUID, body: CertTemplateUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    template = await get_template_or_404(db, template_id, current_user.org_id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(template, key, value)
    await db.commit()
    await db.refresh(template)
    return template


@router.delete("/templates/{template_id}", status_code=204, dependencies=[Depends(require_capability("certificates.manage"))])
async def delete_template(template_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    template = await get_template_or_404(db, template_id, current_user.org_id)
    # Certificates already issued keep their template_id (that FK has no
    # ON DELETE at all — deleting a design doesn't retroactively touch
    # past certificates, since Postgres has nothing to enforce there
    # either way once the template's gone). Course.certificate_template_id
    # and Module.certificate_template_id are a different story: THEIR FK
    # has no ON DELETE either, which defaults to RESTRICT — so without
    # clearing them first, this delete would just fail outright for any
    # course/module still pointing at this template. Clear those back to
    # "use the org's default template" (None) rather than leaving the
    # delete blocked or, worse, leaving a dangling reference if this were
    # ever run as a raw DB operation that skips the FK check.
    await db.execute(update(Course).where(Course.certificate_template_id == template_id).values(certificate_template_id=None))
    await db.execute(update(Module).where(Module.certificate_template_id == template_id).values(certificate_template_id=None))
    await db.delete(template)
    await db.commit()


# ---------- Issued certificates ----------
@router.get("", response_model=list[CertificateOut], dependencies=[Depends(require_capability("certificates.view"))])
async def list_issued(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await list_certificates(db, current_user.org_id)


@router.post("", response_model=CertificateOut, status_code=201, dependencies=[Depends(require_capability("certificates.manage"))])
async def issue(body: CertificateIssueRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await issue_certificate(db, current_user.org_id, body.user_id, body.course_id, body.template_id)


@router.delete("/{cert_id}", status_code=204, dependencies=[Depends(require_capability("certificates.manage"))])
async def revoke(cert_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    cert = await get_certificate_or_404(db, cert_id, current_user.org_id)
    await db.delete(cert)
    await db.commit()


# ---------- Public verification — no auth, backs the share page + QR code ----------
@router.get("/verify/{code}", response_model=CertificateOut)
async def verify(code: str, db: AsyncSession = Depends(get_db)):
    return await get_certificate_public(db, code)
