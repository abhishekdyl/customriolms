"""Organization Settings → Branding — an Org Admin's own portal-wide
look-and-feel (logo/colour, font/size, menu/footer, sign-in page,
registration page, logo-and-banner layout, pattern), modeled on the
reference screenshots that drove this feature.

Staged, deliberately (per the scoping conversation that started this):
this phase is SETTINGS-UI ONLY — every field below round-trips through
GET/PATCH /orgs/me/branding and the uploads below, and the Branding
tabs show a live preview of what's been entered, but none of it is yet
wired into how the sidebar, learner pages, sign-in screen or
registration screen actually render. That wiring (making the font
choice load site-wide, the pattern show on /login, etc.) is deliberately
follow-up work once this settings surface itself is in place — see the
chat this shipped from for why "UI first, then wire it up tab by tab"
was chosen over trying to land both at once.

Distinct from two other, older things that sound similar:
- Org.brand_color / OrgSmtpSettings.email_look — this org's OUTBOUND
  EMAIL styling only (notification_service's HTML email renderer).
  Unrelated to anything here.
- PlatformSettings.brand_* — the Super Admin's own, platform-wide
  login/register page styling. Per-PLATFORM, not per-org, and not a
  tabbed page at all. Unrelated to anything here.
"""
from dataclasses import dataclass
from typing import Callable

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.org import Org
from app.models.user import User
from app.services import storage_service

# The "Font and size" tab's 9-option picker. "custom" pairs with
# Org.portal_custom_font_key (an uploaded .ttf/.otf/.woff/.woff2).
PORTAL_FONT_CHOICES = (
    "schibsted_grotesk", "inter", "open_sans", "roboto", "source_sans",
    "noto_sans", "poppins", "mukta", "custom",
)

# The "Pattern" tab's 6 picture choices.
PORTAL_PATTERN_CHOICES = ("squares", "tractor", "truck", "bus", "car", "healthcare")


@dataclass(frozen=True)
class UploadSlot:
    # Which Org column holds the storage key for this slot.
    key_column: str
    # storage_service validator to run against the incoming file.
    validate: Callable[..., None]
    # storage_service's component/filearea pair this slot is filed
    # under (itemid is always the org's own id — one slot per org).
    filearea: str


# Every upload button the Branding tabs have, keyed by what the
# frontend sends as {slot} in POST/DELETE /orgs/me/branding/upload/{slot}.
BRANDING_UPLOAD_SLOTS: dict[str, UploadSlot] = {
    "logo_dark": UploadSlot("portal_logo_dark_key", storage_service.validate_logo_upload, "branding_logo_dark"),
    "favicon": UploadSlot("portal_favicon_key", storage_service.validate_image_upload, "branding_favicon"),
    "custom_font": UploadSlot("portal_custom_font_key", storage_service.validate_font_upload, "branding_font"),
    "sign_in_banner": UploadSlot("portal_sign_in_banner_image_key", storage_service.validate_image_upload, "branding_sign_in_banner"),
    "sign_in_banner_phone": UploadSlot("portal_sign_in_banner_image_phone_key", storage_service.validate_image_upload, "branding_sign_in_banner_phone"),
    "registration_banner": UploadSlot("portal_registration_banner_image_key", storage_service.validate_image_upload, "branding_registration_banner"),
    "registration_banner_phone": UploadSlot("portal_registration_banner_image_phone_key", storage_service.validate_image_upload, "branding_registration_banner_phone"),
}


def branding_out_fields(org: Org) -> dict:
    """Builds the dict OrgBrandingOut.model_validate() takes — plain
    fields pass straight through; every *_key column is resolved to a
    fresh presigned *_url alongside it (same presigned-on-read pattern
    as OrgOut._resolve_logo_url), never the raw key."""
    return {
        "portal_brand_color": org.portal_brand_color,
        "portal_button_color": org.portal_button_color,
        "portal_logo_dark_mode": org.portal_logo_dark_mode,
        "portal_logo_dark_url": storage_service.presigned_get_url(org.portal_logo_dark_key) if org.portal_logo_dark_key else None,
        "portal_banner_panel_position": org.portal_banner_panel_position,
        "portal_show_banner_on_registration": org.portal_show_banner_on_registration,
        "portal_favicon_source": org.portal_favicon_source,
        "portal_favicon_url": storage_service.presigned_get_url(org.portal_favicon_key) if org.portal_favicon_key else None,
        "portal_text_size_admin": org.portal_text_size_admin,
        "portal_text_size_learner": org.portal_text_size_learner,
        "portal_font_choice": org.portal_font_choice,
        "portal_custom_font_url": storage_service.presigned_get_url(org.portal_custom_font_key) if org.portal_custom_font_key else None,
        "portal_menu_footer_display": org.portal_menu_footer_display,
        "portal_menu_logo_size": org.portal_menu_logo_size,
        "portal_footer_copyright_enabled": org.portal_footer_copyright_enabled,
        "portal_footer_copyright_text": org.portal_footer_copyright_text,
        "portal_sign_in_heading": org.portal_sign_in_heading,
        "portal_sign_in_subtext": org.portal_sign_in_subtext,
        "portal_sign_in_banner_headline": org.portal_sign_in_banner_headline,
        "portal_sign_in_banner_message": org.portal_sign_in_banner_message,
        "portal_sign_in_banner_image_url": storage_service.presigned_get_url(org.portal_sign_in_banner_image_key) if org.portal_sign_in_banner_image_key else None,
        "portal_sign_in_banner_image_phone_url": storage_service.presigned_get_url(org.portal_sign_in_banner_image_phone_key) if org.portal_sign_in_banner_image_phone_key else None,
        "portal_registration_same_as_sign_in": org.portal_registration_same_as_sign_in,
        "portal_registration_heading": org.portal_registration_heading,
        "portal_registration_subtext": org.portal_registration_subtext,
        "portal_registration_banner_headline": org.portal_registration_banner_headline,
        "portal_registration_banner_message": org.portal_registration_banner_message,
        "portal_registration_banner_image_url": storage_service.presigned_get_url(org.portal_registration_banner_image_key) if org.portal_registration_banner_image_key else None,
        "portal_registration_banner_image_phone_url": storage_service.presigned_get_url(org.portal_registration_banner_image_phone_key) if org.portal_registration_banner_image_phone_key else None,
        "portal_pattern_choice": org.portal_pattern_choice,
        "portal_pattern_style": org.portal_pattern_style,
        "portal_pattern_movement": org.portal_pattern_movement,
        "portal_pattern_words": org.portal_pattern_words,
        "portal_pattern_text_around_wheels": org.portal_pattern_text_around_wheels,
        "portal_pattern_text_middle_of_wheels": org.portal_pattern_text_middle_of_wheels,
    }


async def store_branding_upload(db: AsyncSession, *, org: Org, slot: UploadSlot, file, user: User) -> str:
    """Shared body of the upload endpoint for every slot in
    BRANDING_UPLOAD_SLOTS — validates, stores via the usual dedup-ledger
    upload (same as an org's own logo), sets the key column, returns the
    new key."""
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    slot.validate(file, size)
    record = await storage_service.store_file(
        db, file, org_id=org.id, component="org", filearea=slot.filearea, itemid=org.id, user=user,
    )
    key = storage_service.file_key(record)
    setattr(org, slot.key_column, key)
    return key
