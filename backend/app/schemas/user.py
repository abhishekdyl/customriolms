import uuid
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.user import RoleName, UserStatus

# The three fields an Org Admin's user-edit form treats as mandatory —
# same trio collected when a user is first created (single invite or
# bulk CSV). Role is restricted to the roles an Org Admin can actually
# hand out from that form (see roleOptions in users/page.tsx) — SUPER_ADMIN
# is platform staff and is never grantable through this endpoint, even by
# an Org Admin who edits the request directly. CUSTOM is grantable (an
# org-defined role, see app.models.custom_role.CustomRole) — every schema
# below that accepts role=CUSTOM also requires custom_role_id alongside it.
_ASSIGNABLE_ROLES = (RoleName.ORG_ADMIN, RoleName.TEAM_LEAD, RoleName.LEARNER, RoleName.CUSTOM)


def _require_custom_role_id(role: RoleName, custom_role_id: uuid.UUID | None) -> None:
    if role == RoleName.CUSTOM and custom_role_id is None:
        raise ValueError("custom_role_id is required when role is \"custom\"")
    if role != RoleName.CUSTOM and custom_role_id is not None:
        raise ValueError("custom_role_id can only be set when role is \"custom\"")


class InviteUserRequest(BaseModel):
    email: EmailStr
    team_id: uuid.UUID | None = None
    role: RoleName = RoleName.LEARNER
    # Required when role="custom" (see CustomRole), ignored/must be absent
    # otherwise — _check_custom_role enforces that pairing. Existence and
    # org-ownership are checked in the endpoint, not here (this schema has
    # no DB access).
    custom_role_id: uuid.UUID | None = None
    # Optional only for backward compatibility with any existing caller that
    # doesn't send it — the UI always sends it now. Falls back to the email
    # prefix (see invite_user) when omitted or blank.
    name: str | None = None
    # This org's custom profile field values, keyed by shortname — same
    # shape as ProfileFieldValuesUpdate. The endpoint checks every
    # required field has a non-empty entry here before creating the user,
    # same enforcement bulk CSV invite already had; which fields exist
    # and which are required can only be resolved against the DB, so that
    # check lives in the endpoint, not this schema.
    custom_fields: dict[str, str | None] = {}

    @model_validator(mode="after")
    def _check_custom_role(self):
        _require_custom_role_id(self.role, self.custom_role_id)
        return self


class BulkInviteRow(BaseModel):
    """One row of an uploaded CSV — name/email/team columns, validated
    before any DB write. Documentation only: invite_service.bulk_invite_from_csv
    does its own manual row-by-row validation (so it can collect and
    report per-row problems rather than failing the whole request on
    the first bad row) and does not actually construct this model."""
    name: str
    email: EmailStr
    team_name: str | None = None
    role: RoleName = RoleName.LEARNER
    phone: str | None = None
    location: str | None = None
    city: str | None = None
    country: str | None = None


class BulkInviteResult(BaseModel):
    invited: int
    skipped: list[str]  # emails that already existed — never silently overwritten
    domain_rejected: list[str] = []  # emails outside the org's allowed_domains, if any is set
    seat_limited: list[str] = []  # rows never even attempted because the org ran out of seats partway through


class AdminUpdateUserRequest(BaseModel):
    """The full "view/edit profile" form an Org Admin uses on someone
    else's account. name/email/role are mandatory — the same trio
    required when the user was first created — everything else is an
    optional extra that's simply left alone when omitted."""
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    role: RoleName
    custom_role_id: uuid.UUID | None = None  # required iff role="custom" — see _check_custom_role
    team_id: uuid.UUID | None = None
    phone: str | None = Field(default=None, max_length=30)
    job_title: str | None = Field(default=None, max_length=120)
    location: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=500)
    country: str | None = Field(default=None, max_length=100)

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Name can't be empty")
        return v

    @field_validator("role")
    @classmethod
    def _assignable_role(cls, v: RoleName) -> RoleName:
        if v not in _ASSIGNABLE_ROLES:
            raise ValueError(f"role must be one of {', '.join(r.value for r in _ASSIGNABLE_ROLES)}")
        return v

    @model_validator(mode="after")
    def _check_custom_role(self):
        _require_custom_role_id(self.role, self.custom_role_id)
        return self


class UpdateRoleRequest(BaseModel):
    role: RoleName
    custom_role_id: uuid.UUID | None = None  # required iff role="custom" — see _check_custom_role

    @field_validator("role")
    @classmethod
    def _assignable_role(cls, v: RoleName) -> RoleName:
        if v not in _ASSIGNABLE_ROLES:
            raise ValueError(f"role must be one of {', '.join(r.value for r in _ASSIGNABLE_ROLES)}")
        return v

    @model_validator(mode="after")
    def _check_custom_role(self):
        _require_custom_role_id(self.role, self.custom_role_id)
        return self


class UpdateTeamRequest(BaseModel):
    team_id: uuid.UUID | None  # null moves the user to "no team"


class BulkUpdateTeamRequest(BaseModel):
    """Assign or unassign several users to/from a team in one call — the
    Teams page's multi-select "Assign"/"Unassign" action, instead of one
    PATCH /{user_id}/team per row."""
    user_ids: list[uuid.UUID] = Field(min_length=1)
    team_id: uuid.UUID | None  # null unassigns every listed user


class TeamMembershipUpdate(BaseModel):
    """Add or remove several users' membership in ONE team, without
    touching any of their other teams — see team_service.py's
    add_team_membership/remove_team_membership. The Teams page's and
    My Team's own per-team "add"/"remove" actions use this, not
    UpdateTeamRequest/BulkUpdateTeamRequest (those REPLACE a user's
    whole team set with just one — still used by invite/bulk-CSV/
    profile edit, which only ever mean a single starting team)."""
    user_ids: list[uuid.UUID] = Field(min_length=1)
    team_id: uuid.UUID
    action: Literal["add", "remove"]


class ManagedTeamsUpdate(BaseModel):
    """Org-Admin-only: which teams a specific Team Lead can see and
    manage — see User.managed_team_ids's docstring. null resets them
    back to the default (every team in the org); an explicit list
    (including []) narrows them to exactly those teams."""
    team_ids: list[uuid.UUID] | None = None


class UpdateUserStatusRequest(BaseModel):
    """Suspend/reactivate — distinct from DELETE (which deactivates,
    a one-way soft delete). Only ACTIVE and SUSPENDED are valid targets
    here; INVITED/DEACTIVATED are set by other flows, not this one."""
    status: UserStatus


class AcceptInviteRequest(BaseModel):
    token: str
    password: str


class UserOut(BaseModel):
    id: uuid.UUID
    firstname: str
    lastname: str
    full_name: str
    username: str
    email: str
    role: RoleName
    custom_role_id: uuid.UUID | None = None
    custom_role_name: str | None = None  # filled in by the endpoint via a join, not stored on the row
    # This user's actual permission set — None means "every capability"
    # (Super Admin / Org Admin), otherwise the exact list Team Lead or
    # their custom role grants. Filled in by every endpoint that returns
    # UserOut via permission_service.user_capabilities, mainly so the
    # frontend sidebar/buttons can show only what a Team Lead or custom
    # role can actually use — never the sole enforcement (the API's own
    # require_capability checks are; see deps.py).
    capabilities: list[str] | None = None
    status: UserStatus
    team_id: uuid.UUID | None  # this user's PRIMARY team only — see User.teams/TeamMembership's docstring
    team_name: str | None = None  # filled in by the endpoint via a join, not stored on the row
    # The full, possibly-several-teams membership — see
    # TeamMembership's docstring. Always includes team_id/team_name
    # above (the primary is one of these). Filled straight from
    # user.teams (eager-loaded), no extra join needed.
    team_ids: list[uuid.UUID] = []
    team_names: list[str] = []
    # Only meaningful when role == "team_lead" — see User.managed_team_ids's
    # docstring. null = sees/manages every team in the org (the default);
    # a list (possibly empty) = restricted to exactly these team ids.
    managed_team_ids: list[uuid.UUID] | None = None
    city: str | None = None
    country: str | None = None
    pincode: str | None = None
    timezone: str | None = None
    preferred_language: str | None = None
    phone: str | None = None
    job_title: str | None = None
    location: str | None = None
    bio: str | None = None

    # Internal-only — pulled off the ORM row by from_attributes same as
    # every other field, read once by the validator below, then excluded
    # from the actual JSON response (Field(exclude=True)) so UserOut's
    # API shape doesn't change. See User.original_email's docstring.
    original_email: str | None = Field(default=None, exclude=True)
    original_username: str | None = Field(default=None, exclude=True)

    @model_validator(mode="after")
    def _restore_original_identity_when_deactivated(self) -> "UserOut":
        """remove_user overwrites a deactivated user's own email/username
        with a guaranteed-unique placeholder (deleted_<id>@_deactivated.
        local) so that email/username can be reused for a genuinely
        fresh account afterward — Moodle's own delete-user convention.
        Every endpoint that returns a UserOut should show the real,
        human one instead of that placeholder; doing it here, once,
        means every one of them does without needing its own code for
        it."""
        if self.status == UserStatus.DEACTIVATED:
            if self.original_email:
                self.email = self.original_email
            if self.original_username:
                self.username = self.original_username
        return self

    class Config:
        from_attributes = True


class LearnerProgressOut(BaseModel):
    """One learner's rolled-up progress, for the Org Admin / Team Lead
    dashboards — see dashboard_service.learner_progress_map."""
    user_id: uuid.UUID
    progress_pct: int
    assigned_count: int
    not_started_count: int
