"""An org's public marketing landing page — Org Admin's own page-builder
at /{org}/landing-page, rendered for anyone (no auth) at the bare
/{org_slug} URL once Org.landing_page_enabled is true (see orgs.py's
toggle_landing_page and the public get_public_landing_page endpoint).

Deliberately schema-light: `data` is a free-form JSONB blob rather than
one Pydantic model per section type, because there are a dozen section
types (navbar, hero, feature, cta, footer, stats, testimonials,
logo_cloud, faq, gallery, video, team) each with their own handful of
fields, lists of sub-items (gallery images, FAQ entries, team members),
and the two sides (admin builder form, public renderer) are both
TypeScript already carrying the real per-type shape — a third,
server-side schema per type would just be a fourth place to keep all
twelve in sync. The one convention the backend DOES enforce: any image
stored anywhere inside `data` (however deeply nested) lives under a key
ending in "_key" holding a permanent storage key, never a resolved URL
— see landing_page_service.resolve_image_urls, which walks that
convention generically to add a fresh "_url" sibling on every read,
exactly like Org.logo_key/logo_url and PlatformSettings.brand_logo_key/
brand_logo_url already do for their one logo slot each.
"""
import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class LandingPageSectionType(str, enum.Enum):
    NAVBAR = "navbar"
    HERO = "hero"
    FEATURE = "feature"
    CTA = "cta"
    FOOTER = "footer"
    STATS = "stats"
    TESTIMONIALS = "testimonials"
    LOGO_CLOUD = "logo_cloud"
    FAQ = "faq"
    GALLERY = "gallery"
    VIDEO = "video"
    TEAM = "team"
    CURRICULUM = "curriculum"


class LandingPageSection(Base):
    __tablename__ = "landing_page_sections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # ondelete="CASCADE" so a Super Admin's plain DELETE /orgs/{id} (only
    # ever allowed on an already-empty org) doesn't need to know about
    # this table to succeed — org_deletion_service's own full cascade
    # also explicitly clears these first, so this is a second, redundant
    # safety net, not the only one.
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id", ondelete="CASCADE"), nullable=False, index=True)
    type: Mapped[LandingPageSectionType] = mapped_column(nullable=False)
    # Where this section sits top-to-bottom on the page — the builder's
    # reorder action just rewrites every section's position for the org
    # in one go (see reorder_landing_page_sections).
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    data: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc), nullable=False,
    )
