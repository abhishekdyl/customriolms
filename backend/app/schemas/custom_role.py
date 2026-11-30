import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models.custom_role import RoleScope

_VALID_SCOPES = (RoleScope.ORG, RoleScope.OWN_TEAM)


class CustomRoleIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=300)
    scope: str = RoleScope.ORG
    capabilities: list[str] = []

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Name can't be empty")
        return v

    @field_validator("scope")
    @classmethod
    def _valid_scope(cls, v: str) -> str:
        if v not in _VALID_SCOPES:
            raise ValueError(f"scope must be one of {', '.join(_VALID_SCOPES)}")
        return v


class CustomRoleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=300)
    scope: str | None = None
    capabilities: list[str] | None = None

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = " ".join(v.split())
        if not v:
            raise ValueError("Name can't be empty")
        return v

    @field_validator("scope")
    @classmethod
    def _valid_scope(cls, v: str | None) -> str | None:
        if v is not None and v not in _VALID_SCOPES:
            raise ValueError(f"scope must be one of {', '.join(_VALID_SCOPES)}")
        return v


class CustomRoleOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str
    scope: str
    capabilities: list[str]
    user_count: int = 0  # filled in by the list endpoint, not stored on the row
    created_at: datetime

    class Config:
        from_attributes = True


class CapabilityOut(BaseModel):
    key: str
    label: str


class CapabilityGroupOut(BaseModel):
    group: str
    capabilities: list[CapabilityOut]


class RoleArchetypeOut(BaseModel):
    """A starting point for the "New role" form — same idea as Moodle's
    "Use role or archetype as start point": pick one of these first and
    the capability checklist + scope come pre-filled with that
    archetype's set, which the admin can then freely add to or remove
    from before saving. Purely a frontend convenience — picking one
    doesn't link the new role to it in any way, it's just a starting
    checkbox state. See permission_service.BUILTIN_CAPABILITIES."""
    key: str
    label: str
    description: str
    scope: str
    capabilities: list[str]


class BuiltinRoleOut(BaseModel):
    """Team Lead or Learner, as an editable row on the Roles page — see
    Org.team_lead_capabilities/learner_capabilities's docstring. Unlike
    CustomRoleOut this isn't backed by its own table row; it's always
    computed fresh from the org's two override columns (null or not)."""
    role: str  # "team_lead" | "learner"
    label: str
    capabilities: list[str]  # EFFECTIVE set — the override if one is set, else default_capabilities
    default_capabilities: list[str]  # the hardcoded default this role would have with no override at all
    is_customized: bool  # True iff this org has ever saved an override for this role (even an empty one)


class BuiltinRoleUpdate(BaseModel):
    # None clears the override (back to "follow the hardcoded default").
    # [] is a deliberate, different choice: zero capabilities, saved
    # explicitly — see Org's docstring on why these aren't the same thing.
    capabilities: list[str] | None = None
