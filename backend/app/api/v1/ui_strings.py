"""UI string customisation — Moodle-"Language customisation"-style
per-org, per-language overrides of main nav labels / page headings /
buttons / section labels (see app/core/ui_strings.py's docstring for
the full design and why the scope is deliberately this narrow).
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.core.ui_strings import UI_STRINGS, resolve_ui_strings
from app.models.org import Org
from app.models.user import User

router = APIRouter(prefix="/api/v1/orgs", tags=["ui-strings"])

org_admin_only = [Depends(require_capability("org_settings.manage"))]


class UIStringItemOut(BaseModel):
    key: str
    section: str
    default: str
    value: str  # this org's current text for the requested language — == default when no override is set


class UIStringsEditOut(BaseModel):
    lang: str
    items: list[UIStringItemOut]


class UIStringsUpdateRequest(BaseModel):
    lang: str
    # Only the keys being changed need to be sent; a key mapped to an
    # empty/whitespace-only string clears that override back to default
    # rather than storing an empty string as "the override".
    overrides: dict[str, str]


async def _get_org(db: AsyncSession, org_id) -> Org:
    result = await db.execute(select(Org).where(Org.id == org_id))
    org = result.scalar_one()
    return org


@router.get("/me/ui-strings", response_model=UIStringsEditOut, dependencies=org_admin_only)
async def get_my_org_ui_strings(lang: str = "en", db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """The org admin's edit screen for one language at a time — every
    overridable key, its English default, and this org's current value
    for `lang` (== default wherever no override is set yet)."""
    org = await _get_org(db, current_user.org_id)
    resolved = resolve_ui_strings(org.ui_string_overrides, lang)
    return UIStringsEditOut(
        lang=lang,
        items=[UIStringItemOut(key=s.key, section=s.section, default=s.default, value=resolved[s.key]) for s in UI_STRINGS],
    )


@router.put("/me/ui-strings", response_model=UIStringsEditOut, dependencies=org_admin_only)
async def update_my_org_ui_strings(
    body: UIStringsUpdateRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    org = await _get_org(db, current_user.org_id)
    # Reassign the whole dict (not in-place mutation) — SQLAlchemy only
    # detects a JSONB column changed when the Python object identity
    # itself changes, same reasoning as every other JSONB column already
    # in this codebase (e.g. Module.restrictions).
    overrides = dict(org.ui_string_overrides or {})
    lang_overrides = dict(overrides.get(body.lang) or {})
    known_keys = {s.key for s in UI_STRINGS}
    for key, value in body.overrides.items():
        if key not in known_keys:
            continue  # ignore anything not in the registry rather than erroring — the registry can shrink/change over releases
        if value.strip():
            lang_overrides[key] = value
        else:
            lang_overrides.pop(key, None)
    if lang_overrides:
        overrides[body.lang] = lang_overrides
    else:
        overrides.pop(body.lang, None)
    org.ui_string_overrides = overrides
    await db.commit()

    resolved = resolve_ui_strings(org.ui_string_overrides, body.lang)
    return UIStringsEditOut(
        lang=body.lang,
        items=[UIStringItemOut(key=s.key, section=s.section, default=s.default, value=resolved[s.key]) for s in UI_STRINGS],
    )


@router.get("/ui-strings/resolved", response_model=dict[str, str])
async def get_resolved_ui_strings(
    lang: str | None = None, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """What the frontend actually renders from — any authenticated user
    in the org (not just an org admin), since every role's UI reads
    these labels. A flat key -> text map, already resolved through all
    three layers in resolve_ui_strings' docstring.

    `lang` defaults through the same precedence Moodle itself uses —
    user profile setting, then site/org default, then English:
    this user's own "Preferred language" (User.preferred_language,
    settable via PATCH /auth/me/language) if they've set one, else this
    org's own "Default language" (Org.default_language, settable via
    PATCH /orgs/me), else English. The frontend is also free to pass
    `lang` explicitly (e.g. a future "preview as" control), which always
    wins over both."""
    org = await _get_org(db, current_user.org_id)
    effective_lang = lang or current_user.preferred_language or org.default_language or "en"
    return resolve_ui_strings(org.ui_string_overrides, effective_lang)
