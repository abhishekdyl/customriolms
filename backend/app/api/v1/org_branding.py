from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.org import Org
from app.models.user import User
from app.schemas.org import BrandingUploadSlot, OrgBrandingOut, OrgBrandingUpdateRequest
from app.services import org_branding_service

router = APIRouter(prefix="/api/v1/orgs/me/branding", tags=["org-branding"])

# Same capability as the rest of Organization Settings — see
# app/api/v1/orgs.py's org_admin_only.
org_admin_only = [Depends(require_capability("org_settings.manage"))]


async def _get_my_org(db: AsyncSession, current_user: User) -> Org:
    org = (await db.execute(select(Org).where(Org.id == current_user.org_id))).scalar_one_or_none()
    if org is None:
        raise HTTPException(status_code=404, detail="Org not found")
    return org


@router.get("", response_model=OrgBrandingOut, dependencies=org_admin_only)
async def get_branding(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    org = await _get_my_org(db, current_user)
    return OrgBrandingOut.model_validate(org_branding_service.branding_out_fields(org))


@router.patch("", response_model=OrgBrandingOut, dependencies=org_admin_only)
async def update_branding(
    body: OrgBrandingUpdateRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    org = await _get_my_org(db, current_user)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(org, field, value)
    await db.commit()
    await db.refresh(org)
    return OrgBrandingOut.model_validate(org_branding_service.branding_out_fields(org))


@router.post("/upload/{slot}", response_model=OrgBrandingOut, dependencies=org_admin_only)
async def upload_branding_asset(
    slot: BrandingUploadSlot, file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    org = await _get_my_org(db, current_user)
    upload_slot = org_branding_service.BRANDING_UPLOAD_SLOTS[slot]
    await org_branding_service.store_branding_upload(db, org=org, slot=upload_slot, file=file, user=current_user)
    await db.commit()
    await db.refresh(org)
    return OrgBrandingOut.model_validate(org_branding_service.branding_out_fields(org))


@router.delete("/upload/{slot}", response_model=OrgBrandingOut, dependencies=org_admin_only)
async def delete_branding_asset(
    slot: BrandingUploadSlot, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    org = await _get_my_org(db, current_user)
    upload_slot = org_branding_service.BRANDING_UPLOAD_SLOTS[slot]
    setattr(org, upload_slot.key_column, None)
    await db.commit()
    await db.refresh(org)
    return OrgBrandingOut.model_validate(org_branding_service.branding_out_fields(org))
