import enum
import uuid
from datetime import datetime

from sqlalchemy import ARRAY, DateTime, Enum, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class RoleName(str, enum.Enum):
    SUPER_ADMIN = "super_admin"   # RioSmartech staff, cross-org
    ORG_ADMIN = "org_admin"       # full control within their org
    TEAM_LEAD = "team_lead"       # scoped to their own team(s)
    LEARNER = "learner"           # self-scoped only
    # An org-defined role beyond these four (see app.models.custom_role.
    # CustomRole) — a user with this role MUST also have custom_role_id
    # set; that row (name, scope, capabilities) is what actually governs
    # what they can do, this enum value is just "not one of the fixed
    # four, go look at custom_role". See permission_service.py for how
    # every permission check resolves this.
    CUSTOM = "custom"


class UserStatus(str, enum.Enum):
    INVITED = "invited"   # invite sent, password not yet set
    ACTIVE = "active"
    SUSPENDED = "suspended"      # reversible — user stays visible with a badge
    DEACTIVATED = "deactivated"  # soft delete — never hard-delete a user with progress history


def split_full_name(full_name: str) -> tuple[str, str]:
    """Splits a single display-name string into (firstname, lastname) —
    used only at creation time (register/invite/bulk-CSV still collect one
    "name" field from the admin/learner) so the firstname/lastname columns
    always have something sensible in them. First whitespace-separated
    token is firstname, everything else is lastname (empty string if the
    name was a single word) — good enough for a one-time split; the user
    can separate them properly afterward via their own profile edit."""
    parts = (full_name or "").split(None, 1)
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[1]


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    team_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id"), nullable=True)
    # Only meaningful for RoleName.TEAM_LEAD — which teams this lead can
    # see and manage. A Team Lead no longer needs to be a *member* of a
    # team (via team_id above) to lead it — this is a separate, explicit
    # list of team ids. NULL (every Team Lead starts here) means "every
    # team in the org, no restriction" — matching the product default
    # that a Team Lead manages every created team unless narrowed. An
    # Org Admin can set this to an explicit list via PATCH
    # /users/{id}/managed-teams; an empty list is a deliberately
    # different state from NULL — "given zero teams on purpose" — same
    # null-vs-[] convention as Org.team_lead_capabilities. See
    # permission_service.visible_team_ids for how every other service
    # reads this.
    managed_team_ids: Mapped[list[uuid.UUID] | None] = mapped_column(
        ARRAY(UUID(as_uuid=True)), nullable=True, default=None
    )

    firstname: Mapped[str] = mapped_column(String(100), nullable=False)
    lastname: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # The actual login identifier (see auth.login) — defaults to a copy of
    # email at creation time and stays mirrored to it unless the org's
    # allow_custom_username setting lets the user pick their own (see
    # update_me/UpdateProfileRequest). Deliberately has NO relationship to
    # firstname/lastname. Unique, never null — every user logs in by
    # *something* in this column even before they've customized it.
    username: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # Set once, at the moment remove_user deactivates this row (never
    # touched again — a second deactivate can't happen without a
    # reactivate path, which doesn't exist). Preserves the real email/
    # username for display (Users & Access history, audit log, support
    # tickets) after email/username on the row itself have been
    # overwritten with a guaranteed-unique "deleted_<id>@_deactivated.
    # local" placeholder, same as Moodle's own delete-a-user convention —
    # see remove_user's docstring for why: unique=True on both columns
    # above is unconditional, so a DEACTIVATED row would otherwise block
    # ever reusing that email/username for a genuinely fresh account.
    # NULL for every user that's never been deactivated.
    original_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    original_username: Mapped[str | None] = mapped_column(String(255), nullable=True)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)  # null until an invited user sets one
    role: Mapped[RoleName] = mapped_column(Enum(RoleName), default=RoleName.LEARNER, nullable=False)
    # Only meaningful when role == RoleName.CUSTOM — see CustomRole's
    # docstring and RoleName.CUSTOM's. Left null (and ignored) for every
    # built-in role.
    custom_role_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("custom_roles.id"), nullable=True)
    status: Mapped[UserStatus] = mapped_column(Enum(UserStatus), default=UserStatus.ACTIVE, nullable=False)
    invite_token: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    # True for every admin-created account (single invite or bulk CSV) —
    # they start on the shared default password, so the very first login
    # must swap it for something only they know before anything else works.
    must_change_password: Mapped[bool] = mapped_column(default=False, nullable=False)

    # Forgot-password flow (see auth.forgot_password/reset_password). Only
    # the SHA-256 hash of the reset token is ever stored — same reasoning
    # as a password: a leaked DB row must not hand out a usable token.
    # Both null outside of an active, unexpired reset request; a login
    # doesn't clear them (they just expire), but a successful reset does.
    reset_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    reset_token_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Referral program (see referral_service.py). NULL until this user
    # has actually opened the "Refer & earn" card once — generated
    # lazily on first read rather than at every account-creation call
    # site (register/register_user/google_register/google_join/admin
    # invite/bulk CSV invite all create a User row; a code only needs to
    # exist once someone's actually going to share it). A code that's
    # never been generated simply can't be typed in by anyone yet,
    # which is fine — nobody could have been given it.
    referral_code: Mapped[str | None] = mapped_column(String(16), nullable=True, unique=True, index=True)
    # Set once, at registration (register_user/google_join — the two
    # self-serve "join an existing org" flows; an admin-invited or
    # org-creator account never has one), when the visitor typed a
    # referral_code that resolved to this user. Read by
    # users.update_user_status when flipping INVITED -> ACTIVE, which is
    # when the referral actually pays out (see ReferralAward's
    # docstring for why approval-time, not signup-time).
    referred_by_user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)

    # Google Sign-In (see auth.google_login). The Google account's stable
    # numeric "sub" claim — never the email, which a Google account can
    # change. Unique and null for every account that has never linked
    # Google. hashed_password stays nullable (already true for invited
    # users) so a Google-only account needs no password at all until the
    # person sets one explicitly.
    google_sub: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True, index=True)

    # Self-service profile — editable by the user themselves (email is the
    # login identity, not editable here; username's editability is gated
    # by the org's allow_custom_username setting, enforced in auth.py).
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    job_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    bio: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Free-text, not a fixed country list — just what a module's
    # profile_field restriction (see Module.restrictions) can match
    # against, e.g. "only learners whose country is China".
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Required (enforced in auth.py's update_profile) for SUPER_ADMIN and
    # ORG_ADMIN specifically — every other role leaves this optional,
    # same split as Org.pincode being required for an org's own billing
    # details but not for its learners.
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # IANA zone name (e.g. "Asia/Kolkata"); free text like country/city,
    # not validated against a fixed list. Kept hidden from every Edit
    # Profile form for now (no UI writes it) but the column stays — a
    # future feature (scheduling reminders in the learner's own time,
    # say) may want it without a migration to bring it back.
    timezone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # Moodle-style "Preferred language" (Site admin → Users → … → Edit
    # profile → Preferred language): which language's UI string
    # overrides (see app/core/ui_strings.py) this user is resolved
    # against, not course/quiz CONTENT — that's the separate {mlang}
    # system (app/core/languages.py / frontend's lib/mlang.ts), which
    # every viewer resolves the same way regardless of this column.
    # ISO 639-1, validated against app.core.languages.SUPPORTED_LANGUAGE_CODES
    # at the schema layer (see UpdateLanguageRequest). NULL means "no
    # preference set yet" — resolved as the org's own English default,
    # same as an org with zero ui_string_overrides for every language.
    preferred_language: Mapped[str | None] = mapped_column(String(5), nullable=True)
    # Object-storage key into the new `files` table ledger
    # (component="user", filearea="avatar", itemid=user.id) — not a raw
    # URL, same pattern as Module.file_key; the URL is rebuilt fresh on
    # every read (presigned on R2, or the local file route).
    avatar_key: Mapped[str | None] = mapped_column(String(500), nullable=True)

    org: Mapped["Org"] = relationship(back_populates="users")
    team: Mapped["Team | None"] = relationship(back_populates="users")
    # The full, many-to-many set of teams this user belongs to — see
    # TeamMembership's docstring on why this exists alongside team_id
    # above (a single "primary team" for old single-value call sites).
    # Eager (selectin), not lazy, same reasoning as custom_role below:
    # every course-assignment/report-scoping check that reads this needs
    # it synchronously off the User object a query already loaded, with
    # no extra awaited query at the call site.
    teams: Mapped[list["Team"]] = relationship(
        secondary="team_memberships", back_populates="members", lazy="selectin",
    )
    # Eager (selectin), not lazy — every permission check (require_capability,
    # is_team_scoped) needs this read synchronously off the User object
    # get_current_user already loaded, with no extra awaited query at the
    # call site. See CustomRole.
    custom_role: Mapped["CustomRole | None"] = relationship(back_populates="users", lazy="selectin")  # noqa: F821

    @property
    def full_name(self) -> str:
        """Display name — every consumer that used to read `user.name`
        now reads this instead. firstname/lastname have no relationship
        to username by design (see split_full_name's docstring)."""
        return f"{self.firstname} {self.lastname}".strip()
