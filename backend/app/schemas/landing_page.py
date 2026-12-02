import json

from pydantic import BaseModel, Field, field_validator

from app.models.landing_page import LandingPageSectionType
from app.services.landing_page_service import MAX_SECTION_DATA_BYTES

_VALID_TYPES = {t.value for t in LandingPageSectionType}


class LandingPageSectionIn(BaseModel):
    """What the builder posts to create or edit one section. `data`'s
    shape is intentionally unvalidated beyond size/type here — see
    app/models/landing_page.py's docstring for why it's schema-light —
    the one thing enforced server-side is the "_key" image-field
    convention living somewhere in whatever shape the builder sends."""
    type: str
    data: dict = Field(default_factory=dict)

    @field_validator("type")
    @classmethod
    def _valid_type(cls, v: str) -> str:
        if v not in _VALID_TYPES:
            raise ValueError(f"Unknown section type '{v}' — must be one of {sorted(_VALID_TYPES)}")
        return v

    @field_validator("data")
    @classmethod
    def _reasonable_size(cls, v: dict) -> dict:
        if len(json.dumps(v)) > MAX_SECTION_DATA_BYTES:
            raise ValueError(f"Section content is too large (max {MAX_SECTION_DATA_BYTES // 1000} KB)")
        return v


class LandingPageSectionUpdateIn(BaseModel):
    """A section's type is fixed at creation — editing only ever replaces
    its `data`, never turns a Hero into a FAQ."""
    data: dict = Field(default_factory=dict)

    @field_validator("data")
    @classmethod
    def _reasonable_size(cls, v: dict) -> dict:
        if len(json.dumps(v)) > MAX_SECTION_DATA_BYTES:
            raise ValueError(f"Section content is too large (max {MAX_SECTION_DATA_BYTES // 1000} KB)")
        return v


class LandingPageSectionOut(BaseModel):
    id: str
    type: str
    position: int
    data: dict

    class Config:
        from_attributes = True


class LandingPageSectionReorderIn(BaseModel):
    # Every section id for this org, in the order they should render —
    # see reorder_landing_page_sections's own validation that this is
    # exactly the current set, nothing missing or foreign.
    ordered_ids: list[str]


class LandingPageEnabledIn(BaseModel):
    enabled: bool


class LandingPageOut(BaseModel):
    """Org Admin's own builder view — includes `enabled` regardless of
    its value, unlike the public endpoint which 404s outright when off."""
    enabled: bool
    sections: list[LandingPageSectionOut]


class PublicLandingPageOut(BaseModel):
    org_name: str
    org_logo_url: str | None = None
    sections: list[LandingPageSectionOut]
