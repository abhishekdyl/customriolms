import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import ARRAY, Boolean, DateTime, Enum, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class OrgPlan(str, enum.Enum):
    # Not purchasable, not shown on the pricing/checkout screen — this is
    # what every self-registered org's plan reads as while it's on its
    # free trial (see auth.py's register/google_register), so the
    # Organizations and Subscriptions pages can show "which orgs are on
    # the free tier" at a glance instead of everyone showing STARTER. A
    # Super Admin can also set it by hand on an org created directly
    # (e.g. a permanent partner/nonprofit account).
    FREE = "free"
    STARTER = "starter"
    GROWTH = "growth"
    ENTERPRISE = "enterprise"


class OrgStatus(str, enum.Enum):
    ACTIVE = "active"
    TRIAL = "trial"
    SUSPENDED = "suspended"


class SchemaProvisionStatus(str, enum.Enum):
    """Schema-per-tenant migration (see the "Schema-per-Tenant Migration
    Plan" doc): tracks whether this org's own Postgres schema
    (schema_name) exists and is safe to route traffic to.

    - PENDING: no tenant schema yet (or it's being built) — every org
      created before this migration starts out here and is routed on the
      OLD shared-table/public-schema path (deps.py's _validate_token
      only switches search_path for READY orgs), so nothing breaks for
      an org sitting at PENDING indefinitely.
    - READY: schema_name's schema exists, has every per-tenant table at
      the current migration head, and (for a pre-existing org) its data
      has been copied and verified — deps.py switches this org's
      requests to it.
    - FAILED: schema creation/migration/copy was attempted and didn't
      finish cleanly — treated exactly like PENDING for routing
      (fail safe to the old shared path, never route to a half-built
      schema), but surfaced separately so Super Admin tooling can flag
      it for a retry instead of it looking like it was simply never
      started.
    - PROVISIONING: the one-click Super Admin "Create schema" action
      (orgs.py's provision_org_schema / tenant_schema_service) is
      actively running for this org right now. Treated exactly like
      PENDING/FAILED for routing (still on the old shared path — this
      org's OWN schema isn't safe to route to until the copy is verified
      and this flips to READY), but is its own value so the
      Organizations page can show "Provisioning…" instead of the button
      looking clickable again mid-run. The org is also put into
      OrgStatus.SUSPENDED (suspension_reason="schema_provisioning") for
      the duration — see Org.schema_provisioning_prior_status's
      docstring — so no request lands on an in-progress schema.
    """
    PENDING = "pending"
    READY = "ready"
    FAILED = "failed"
    PROVISIONING = "provisioning"


PLAN_USER_LIMITS = {OrgPlan.FREE: 10, OrgPlan.STARTER: 20, OrgPlan.GROWTH: 100, OrgPlan.ENTERPRISE: 500}

# Default course-count quota per plan — same per-plan-default-but-
# editable-per-org shape as PLAN_USER_LIMITS/user_limit above (see
# Org.course_limit). None = unlimited (Enterprise's default): a Super
# Admin can still override any plan's course_limit to a specific
# number, or override Enterprise down to a number too, via orgs.py's
# create_org/update_org/activate_license — same as user_limit.
PLAN_COURSE_LIMITS = {OrgPlan.FREE: 1, OrgPlan.STARTER: 5, OrgPlan.GROWTH: 50, OrgPlan.ENTERPRISE: None}

# Default storage quota per plan, in MB — same per-plan-default-but-
# editable-per-org shape as PLAN_USER_LIMITS/user_limit above (see
# Org.storage_limit_mb). Used by usage_monitoring_service to compute
# "X GB of Y GB used" per org and flag orgs over the warning threshold.
PLAN_STORAGE_LIMITS_MB = {
    OrgPlan.FREE: 1024,        # 1 GB
    OrgPlan.STARTER: 5120,     # 5 GB
    OrgPlan.GROWTH: 20480,     # 20 GB
    OrgPlan.ENTERPRISE: 102400,  # 100 GB
}


class Org(Base):
    __tablename__ = "orgs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    # Schema-per-tenant (see the migration plan doc): this org's own
    # Postgres schema, e.g. "org_acme" for slug "acme" — derived from
    # slug at creation (org_service), stored rather than recomputed so a
    # later slug rename (if ever allowed) can never silently orphan an
    # already-provisioned schema. schema_status governs whether deps.py
    # actually routes this org's requests to it yet — see
    # SchemaProvisionStatus's own docstring.
    schema_name: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)
    schema_status: Mapped[SchemaProvisionStatus] = mapped_column(
        Enum(SchemaProvisionStatus, name="schemaprovisionstatus"), default=SchemaProvisionStatus.PENDING, nullable=False,
    )
    plan: Mapped[OrgPlan] = mapped_column(Enum(OrgPlan, name="orgplan"), default=OrgPlan.STARTER, nullable=False)
    status: Mapped[OrgStatus] = mapped_column(Enum(OrgStatus, name="orgstatus"), default=OrgStatus.TRIAL, nullable=False)
    user_limit: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    # Same shape as user_limit above: seeded from PLAN_STORAGE_LIMITS_MB
    # at creation, editable afterward by a Super Admin independent of
    # plan (e.g. a one-off extra allowance for a specific org), read by
    # usage_monitoring_service to compute "X GB of Y GB used".
    storage_limit_mb: Mapped[int] = mapped_column(Integer, default=5120, nullable=False)
    # Same shape again, but nullable: None = unlimited (Enterprise's
    # plan default — see PLAN_COURSE_LIMITS above). Enforced at course
    # creation/duplication/import time (course_service.enforce_course_limit),
    # same spot user_limit is enforced for new seats (invite_service).
    course_limit: Mapped[int | None] = mapped_column(Integer, default=5, nullable=True)
    # Self-serve signup starts every org on a clock: trial_ends_at is set
    # once at creation (now + PlatformSettings.trial_days) and never
    # moved again, even past a license activation (billing.py's
    # verify_payment / orgs.py's activate_license both leave it exactly
    # as it was — see their docstrings). A lazy check in deps.py/auth.py
    # flips status to SUSPENDED the moment anyone touches an expired
    # trial — no scheduler needed. An org Super Admin created directly
    # (orgs.py's create_org) has no trial at all: trial_ends_at stays
    # None and status starts ACTIVE there, not TRIAL. This is also how
    # the Subscriptions page (formerly "Pilots") finds every org that
    # ever came through self-serve registration, whatever its plan or
    # status is now. Note this is a one-time activation, not a recurring
    # subscription: there's no separate "current billing period" column,
    # so a licensed org's own OrgPayment rows (paid_at) are the source of
    # truth for "when they actually paid", not this frozen trial date.
    trial_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Set alongside status=SUSPENDED so the frontend can tell "trial ran
    # out, show the upgrade screen" (login still works, see deps.py) apart
    # from "Super Admin suspended this org" (login blocked outright,
    # unchanged). None for an org that was never suspended, or that was
    # reactivated (cleared on both manual un-suspend and on license
    # activation).
    suspension_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # Set ONLY while schema_status == PROVISIONING (see
    # tenant_schema_service.provision_org_schema), to what `status` /
    # `suspension_reason` were the instant before the one-click
    # "Create schema" action put this org into
    # SUSPENDED/"schema_provisioning" for the duration — so that action
    # can restore EXACTLY what was there before (an org that was already
    # on a trial, or already manually suspended for some other reason,
    # must come back out the same way it went in, not default to
    # ACTIVE). Both cleared back to None the moment provisioning ends
    # (success or failure) — if either is non-None outside of an
    # in-flight PROVISIONING run, that's a bug (a previous run crashed
    # before it could restore), not a normal state.
    schema_provisioning_prior_status: Mapped[OrgStatus | None] = mapped_column(
        Enum(OrgStatus, name="orgstatus"), nullable=True,
    )
    schema_provisioning_prior_suspension_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # Empty = any email domain can join/be invited. Non-empty = invites,
    # bulk-CSV rows, and the public QR/link join flow all reject any email
    # whose domain isn't in this list. Enforced in invite_service, not here.
    allowed_domains: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Org-Admin-requested, Super-Admin-approved "Deactivate / Delete
    # organization" workflow — the Org Admin's one danger-zone button now
    # covers both; there's no separate instant self-service deactivate in
    # the UI any more. All four None = no request in motion.
    # Flow: Org Admin calls POST /orgs/me/request-deletion (optional
    # deletion_request_note) -> sets deletion_requested_at. Super Admin
    # then either rejects (clears both, org untouched) or approves via
    # POST /orgs/{id}/approve-deletion, which sets deletion_approved_at,
    # computes deletion_eligible_at = approved_at + 15 days, AND suspends
    # the org immediately (status=SUSPENDED, suspension_reason=
    # "pending_deletion") the same way a plain Suspend does — every
    # session (including the Org Admin's own) ends right there, so from
    # this point on it's entirely in the Super Admin's hands. The
    # Organizations page then either prompts "this org has been
    # suspended for a while, delete it?" once deletion_eligible_at has
    # passed, or lets the Super Admin force it immediately via POST
    # /orgs/{id}/urgent-delete — both call the same endpoint, which
    # permanently wipes every row via org_deletion_service.cascade_delete_org
    # the moment a Super Admin confirms it (there is no Org-Admin-facing
    # way to execute the actual deletion).
    deletion_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deletion_request_note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    deletion_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deletion_eligible_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Org Admin's public marketing page builder (see app/models/landing_page.py).
    # False by default — an org with no landing page configured yet, or one
    # that's deliberately turned it off, falls straight through to /login at
    # its bare /{org_slug} URL (see the public landing-page route).
    landing_page_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Org profile — edited by the org's own Org Admin on the Org Settings
    # page, distinct from plan/status/user_limit above which only the
    # platform's Super Admin can touch (via orgs.py's super-admin-only
    # endpoints). All nullable/defaulted so existing orgs don't need
    # backfilling.
    industry: Mapped[str | None] = mapped_column(String(100), nullable=True)
    timezone: Mapped[str] = mapped_column(String(50), default="UTC", nullable=False)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # logo_url is legacy/unused — nothing writes to it any more (the
    # upload button used to be unwired). A real upload now goes through
    # POST /orgs/me/logo, storage_service's usual content-addressed
    # store, keyed here; OrgOut computes logo_url fresh from this key on
    # every read (same presigned-on-read pattern as a course's cover
    # image — see CourseOut._resolve_cover_image_url), so logo_url is
    # never read from the column directly once this is set.
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    logo_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Hex color (e.g. "#14142B") used for this org's own outbound email
    # layout ("Banner"/"Card" styles — see notification_service's email
    # rendering) — distinct from PlatformSettings' brand_* fields, which
    # style the platform-wide login/register page, not any one org's mail.
    brand_color: Mapped[str] = mapped_column(String(7), default="#14142B", nullable=False)
    # Off by default: every user's username mirrors their email and login
    # only ever happens by email. Once an Org Admin flips this on, users
    # may set their own custom username from their profile (see
    # auth.update_me) and log in with it afterward — auth.login matches
    # against username OR email either way, so existing email-based
    # logins keep working regardless of this setting.
    allow_custom_username: Mapped[bool] = mapped_column(default=False, nullable=False)

    # Leaderboard point defaults — also edited from Org Settings (the
    # Recognition page's Leaderboard tab, "Points settings"). Applied to
    # every module completion / course completion (= certificate issued)
    # / perfect quiz attempt in this org, UNLESS a PointRule row exists
    # overriding that specific course or module (see point_rule.py and
    # learn_service.points_by_user). Defaults match what used to be
    # hardcoded, global constants (POINTS_PER_MODULE/COURSE/PERFECT_QUIZ)
    # before this became per-org configurable.
    default_module_points: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    default_course_points: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    default_perfect_quiz_points: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    # Points a learner earns when someone they referred (typed this
    # learner's own referral code while joining this org — see
    # referral_service.py) is approved by an Org Admin. 0 = the referral
    # program is effectively off: codes still exist/resolve, but no
    # points are paid out for using one. Same Org Settings section as
    # the three points above.
    referral_points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # This org's OWN Razorpay account — also edited from Org Settings,
    # same self-service section as everything else above. Deliberately
    # separate from PlatformSettings.razorpay_* (the Super Admin's own
    # account, used only for org-subscription billing — see billing.py):
    # a course's paid enrolment (api/v1/courses.py's enrol/checkout) is
    # the ORG selling to its own learners, so that money has to land in
    # the org's own account, not the platform's. None/unconfigured means
    # an Org Admin simply can't turn paid_enrol_enabled on yet (see
    # courses.py's update_course validation) — there's no silent
    # fallback to the platform's account.
    razorpay_key_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    razorpay_key_secret: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # Verifies POST /api/v1/courses/webhook/razorpay/{org_id} — the URL
    # the Org Admin pastes into THEIR OWN Razorpay dashboard's webhook
    # settings (shown back to them on the settings page once key_id is
    # set). Per-org because each org's webhook comes from its own
    # Razorpay account, unlike the platform's single shared webhook.
    razorpay_webhook_secret: Mapped[str | None] = mapped_column(String(200), nullable=True)

    # This org's own GST/billing details — shown as "Billed to" on its
    # subscription invoice (billing.py's get_my_org_payment_invoice).
    # All optional: plenty of orgs (individuals, unregistered small
    # businesses) have no GSTIN at all, and the invoice still renders
    # fine without one — just without that line.
    gstin: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # billing_address is the street/location line; city/pincode are
    # separate so each shows on its own on the invoice and can be
    # collected as its own field on the registration form (see
    # RegisterRequest) without the Org Admin having to re-type a whole
    # address block to fix just the city later.
    billing_address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # Full country name, validated against ALL_COUNTRIES/allowed_countries
    # the same way the learner-join form's own country field already is.
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Full state name, e.g. "Maharashtra" — see PlatformSettings.company_state's
    # docstring for how this decides CGST+SGST vs IGST on the invoice.
    billing_state: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Live Classes — this org's OWN BigBlueButton/Zoom credentials, same
    # self-service section as Razorpay above, and the same reasoning:
    # each org runs its own live classes under its own BBB server/Zoom
    # account, not a platform-shared one — see live_class_service.
    # available_providers() only offers a provider on the "Schedule a
    # live class" form once that org's own credentials here are set.
    #
    # BigBlueButton — a meeting is created lazily, on the first join
    # (see live_class_service.get_join_url), by signing the request with
    # this shared secret; nothing here is itself exposed to the browser.
    bbb_server_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    bbb_shared_secret: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Zoom — a "Server-to-Server OAuth" app's own credentials (Zoom
    # Marketplace → Build App → Server-to-Server OAuth), NOT a personal
    # Zoom login — this org's own Zoom account, the same way
    # razorpay_key_id above is this org's own Razorpay account.
    zoom_account_id: Mapped[str | None] = mapped_column(String(300), nullable=True)
    zoom_client_id: Mapped[str | None] = mapped_column(String(300), nullable=True)
    zoom_client_secret: Mapped[str | None] = mapped_column(String(300), nullable=True)

    # Per-org overrides of what the two non-delegated-by-default built-in
    # roles (Team Lead, Learner) can do — see
    # permission_service.user_capabilities. NULL (the default for every
    # existing/new org) means "use the hardcoded default
    # (_TEAM_LEAD_CAPABILITIES / Learner's empty set)" — unchanged from
    # before this existed. An Org Admin setting either of these (even to
    # an empty list, which is NOT the same as NULL — empty means
    # "deliberately zero capabilities", NULL means "not customized, keep
    # following the hardcoded default as it changes release to release")
    # replaces that role's effective capability set for every user with
    # that role in this org. Super Admin and Org Admin are deliberately
    # NOT overridable this way — they bypass capability checks entirely
    # by design (BUILTIN_CAPABILITIES[...] = None) and editing "all
    # capabilities" doesn't mean anything to override.
    team_lead_capabilities: Mapped[list[str] | None] = mapped_column(ARRAY(String), nullable=True, default=None)
    learner_capabilities: Mapped[list[str] | None] = mapped_column(ARRAY(String), nullable=True, default=None)

    # Moodle-"Language customisation"-style per-org UI terminology
    # override — main nav labels / page headings / buttons / section
    # labels only (never minor copy), one layer PER LANGUAGE so an org
    # can say "Course" in English but something else in Hindi. Shape:
    # {"<lang_code>": {"<string_key>": "<custom text>"}}. The universe of
    # overridable keys (and their English default) lives in
    # app/core/ui_strings.py, NOT here — this column only ever holds
    # this org's overrides, never the registry itself, so adding a new
    # overridable key to the registry needs no migration. A key with no
    # entry for the requested language falls back to the registry's own
    # default text (see api/v1/ui_strings.py's resolve endpoint). `orgs`
    # is a shared/platform table (not per-tenant — see
    # app/core/multi_schema.py), so this column needs no
    # run_in_tenant_schemas loop in its migration.
    ui_string_overrides: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}", nullable=False)

    # --- Portal branding (Organization Settings → Branding) -------------
    # An Org Admin's own portal-wide look-and-feel — distinct from
    # brand_color above (that one only styles this org's OUTBOUND EMAILS)
    # and from PlatformSettings.brand_* (Super-Admin-only, platform-wide
    # login/register page styling for the platform itself). Everything
    # below is settings-UI-only for now (saved here, shown back in the
    # Branding tabs' own previews) — NOT yet wired into how the sidebar,
    # learner pages, sign-in/registration screens actually render; see
    # org_branding_service.py's module docstring for the staged plan.
    # All nullable-with-default so existing orgs need no backfill.
    portal_brand_color: Mapped[str] = mapped_column(String(7), default="#4F46E5", nullable=False)
    portal_button_color: Mapped[str] = mapped_column(String(7), default="#4F46E5", nullable=False)
    # as_is | white | white_box | custom — how the logo appears on a dark
    # menu background; "custom" pairs with portal_logo_dark_key below.
    portal_logo_dark_mode: Mapped[str] = mapped_column(String(20), default="as_is", nullable=False)
    portal_logo_dark_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # "Logo and banner layout" tab — left | right, which side the
    # sign-in/registration banner panel sits on (same concept as
    # PlatformSettings.brand_panel_position, but per-org).
    portal_banner_panel_position: Mapped[str] = mapped_column(String(10), default="right", nullable=False)
    # Registration page's banner is shown by default; an org can turn it
    # off and show a plain registration form instead.
    portal_show_banner_on_registration: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # logo | sign_in_pattern | custom — what shows as the browser-tab icon.
    portal_favicon_source: Mapped[str] = mapped_column(String(20), default="logo", nullable=False)
    portal_favicon_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Text size (px) — admin/report pages vs the pages learners see.
    portal_text_size_admin: Mapped[int] = mapped_column(Integer, default=14, nullable=False)
    portal_text_size_learner: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    # One of PORTAL_FONT_CHOICES (org_branding_service.py) — "custom"
    # pairs with portal_custom_font_key below.
    portal_font_choice: Mapped[str] = mapped_column(String(40), default="inter", nullable=False)
    portal_custom_font_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # logo | text — what the menu/footer shows; menu_logo_size is a 0-200
    # percent slider over the logo's natural size.
    portal_menu_footer_display: Mapped[str] = mapped_column(String(10), default="logo", nullable=False)
    portal_menu_logo_size: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    portal_footer_copyright_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # May contain the literal token "{year}", replaced with the current
    # year wherever this is rendered.
    portal_footer_copyright_text: Mapped[str] = mapped_column(String(300), default="© {year} — all rights reserved.", nullable=False)
    # Sign-in page text + banner (computer and phone variants).
    portal_sign_in_heading: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    portal_sign_in_subtext: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    portal_sign_in_banner_headline: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    portal_sign_in_banner_message: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    portal_sign_in_banner_image_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    portal_sign_in_banner_image_phone_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Registration page — same shape as sign-in; when
    # portal_registration_same_as_sign_in is true the frontend shows the
    # sign-in page's own values as read-only placeholders instead of
    # these (see the Registration tab's "Same as the sign-in page" note).
    portal_registration_same_as_sign_in: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    portal_registration_heading: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    portal_registration_subtext: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    portal_registration_banner_headline: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    portal_registration_banner_message: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    portal_registration_banner_image_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    portal_registration_banner_image_phone_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Pattern tab — an animated/static decorative background choice.
    # One of PORTAL_PATTERN_CHOICES; style is large_single | small_repeated
    # | words; movement is still | twinkle | moving.
    portal_pattern_choice: Mapped[str] = mapped_column(String(20), default="squares", nullable=False)
    portal_pattern_style: Mapped[str] = mapped_column(String(20), default="large_single", nullable=False)
    portal_pattern_movement: Mapped[str] = mapped_column(String(10), default="still", nullable=False)
    # Comma-separated word list, used only when portal_pattern_style == "words".
    portal_pattern_words: Mapped[str] = mapped_column(String(2000), default="", nullable=False)
    portal_pattern_text_around_wheels: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    portal_pattern_text_middle_of_wheels: Mapped[str] = mapped_column(String(100), default="", nullable=False)

    teams: Mapped[list["Team"]] = relationship(back_populates="org")
    users: Mapped[list["User"]] = relationship(back_populates="org")
