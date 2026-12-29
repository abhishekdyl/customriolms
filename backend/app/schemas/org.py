import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.org import OrgPlan, OrgStatus, SchemaProvisionStatus
from app.schemas.profile_field import ProfileFieldOut
from app.services import storage_service


class OrgLookupOut(BaseModel):
    """What the public user-registration form gets back after a visitor
    types an org's slug/code — just enough to show "You're joining
    <name>" and, if this org's admin has defined any custom profile
    fields (see profile_field_service), which of them are required —
    before the visitor fills in the rest. Nothing else about the org
    (plan, seats, admin, domains) is exposed here."""
    name: str
    slug: str
    profile_fields: list[ProfileFieldOut] = []
    # A logo is just branding, not sensitive like plan/seats/admin/domains
    # above — exposed here too so the per-org favicon route
    # (frontend/app/[org]/icon.tsx) can look it up without needing auth.
    logo_url: str | None = None
    logo_key: str | None = Field(default=None, exclude=True)

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _resolve_logo_url(self):
        if self.logo_key:
            self.logo_url = storage_service.presigned_get_url(self.logo_key)
        return self


class OrgOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    plan: OrgPlan
    status: OrgStatus
    user_limit: int
    storage_limit_mb: int
    course_limit: int | None = None  # None = unlimited (Enterprise's plan default)
    allowed_domains: list[str] = []
    created_at: datetime
    industry: str | None = None
    timezone: str = "UTC"
    contact_email: str | None = None
    logo_url: str | None = None
    # Not sent to the client (exclude=True) — same presigned-on-read
    # pattern as CourseOut.cover_image_key/cover_image_url: the storage
    # key is what's permanent, logo_url below is rebuilt fresh from it
    # on every read by _resolve_logo_url.
    logo_key: str | None = Field(default=None, exclude=True)
    brand_color: str = "#14142B"
    allow_custom_username: bool = False
    # Leaderboard point defaults — see Org model's docstring. A specific
    # course/module can override these via PointRule; see the
    # /api/v1/point-rules endpoints.
    default_module_points: int = 10
    default_course_points: int = 50
    default_perfect_quiz_points: int = 20
    # Referral program (see referral_service.py) — same Points settings
    # section as the three above.
    referral_points: int = 0
    user_count: int = 0  # filled in by the endpoint, not stored on the row
    # This org's (first) Org Admin — filled in by the endpoint, not stored
    # on the row. See list_orgs' docstring for why "first" rather than
    # "the" admin. admin_id is what OrgAdminUpdateRequest below targets.
    admin_id: uuid.UUID | None = None
    admin_name: str | None = None
    admin_email: str | None = None
    # Licensing (see models/org.py) — null for an org Super Admin created
    # directly (no trial at all). The Pilots page and the trial-ended
    # upgrade screen both derive their "N days left" / "expired" display
    # from trial_ends_at client-side, rather than this schema precomputing
    # it, so it stays accurate to the second without another round trip.
    trial_ends_at: datetime | None = None
    suspension_reason: str | None = None
    # Schema-per-tenant (see the migration plan doc) — read-only here,
    # purely informational for the Organizations page's "Create schema"
    # button/badge (see provision_org_schema below). schema_name is only
    # ever meaningful once schema_status is READY or PROVISIONING/FAILED
    # from a previous attempt; null means this org has never been
    # provisioned at all.
    schema_status: SchemaProvisionStatus = SchemaProvisionStatus.PENDING
    schema_name: str | None = None
    # This org's own Razorpay account (for paid course enrolment) — see
    # Org model's docstring on these three. Same never-round-trip-the-
    # secret convention as PlatformSettingsOut below: key_id is plain
    # (Razorpay Checkout needs it client-side anyway), the two secrets
    # only ever come back as "is one set", computed by the endpoint.
    razorpay_key_id: str | None = None
    razorpay_key_secret_set: bool = False
    razorpay_webhook_secret_set: bool = False
    # This org's own GST/billing details — real columns, so these DO
    # round-trip plainly (unlike the Razorpay secrets above).
    gstin: str | None = None
    billing_address: str | None = None
    city: str | None = None
    pincode: str | None = None
    country: str | None = None
    billing_state: str | None = None
    # This org's own Live Classes provider credentials — same
    # never-round-trip-the-secret convention as the Razorpay fields
    # above. See Org model's docstring.
    bbb_server_url: str | None = None
    bbb_shared_secret_set: bool = False
    zoom_account_id: str | None = None
    zoom_client_id: str | None = None
    zoom_client_secret_set: bool = False
    # Org-Admin-requests / Super-Admin-approves deletion workflow — see
    # Org model's docstring on these four columns. All null = no deletion
    # in motion for this org.
    deletion_requested_at: datetime | None = None
    deletion_request_note: str | None = None
    deletion_approved_at: datetime | None = None
    deletion_eligible_at: datetime | None = None

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _resolve_logo_url(self):
        if self.logo_key:
            self.logo_url = storage_service.presigned_get_url(self.logo_key)
        return self


class OrgCreateRequest(BaseModel):
    """
    Super admin creating a new customer org from the platform side —
    distinct from POST /auth/register, which is a customer signing
    themselves up. This one also creates that org's first Org Admin.
    """
    org_name: str = Field(min_length=2, max_length=200)
    plan: OrgPlan = OrgPlan.STARTER
    admin_name: str = Field(min_length=1, max_length=200)
    admin_email: EmailStr
    admin_password: str = Field(min_length=8)


class OrgUpdateStatusRequest(BaseModel):
    status: OrgStatus


class OrgUpdateRequest(BaseModel):
    """Edit an existing org's own details — separate from status, which
    has its own endpoint (and its own side effect of kicking every active
    session) and shouldn't be silently changeable via a generic PATCH."""
    name: str | None = Field(default=None, min_length=2, max_length=200)
    plan: OrgPlan | None = None
    user_limit: int | None = Field(default=None, ge=1)
    storage_limit_mb: int | None = Field(default=None, ge=1)
    # None here means "no override" (see orgs.py's update_org: falls
    # back to the new plan's own default when plan is also changing in
    # the same request, otherwise leaves course_limit untouched) — NOT
    # "set to unlimited". To keep an org unlimited, simply omit this
    # field (or leave it blank client-side) rather than sending null.
    course_limit: int | None = Field(default=None, ge=1)
    allowed_domains: list[str] | None = None


class OrgDeletionRequestIn(BaseModel):
    """Org Admin's own request to delete their organization — the start
    of the request/approve/finalize workflow (see Org model's docstring).
    The note is shown to the Super Admin reviewing the request; purely
    informational, never validated."""
    note: str | None = Field(default=None, max_length=1000)


class OrgAdminUpdateRequest(BaseModel):
    """Super Admin editing this org's (first) Org Admin from the
    Organizations page — a customer's own Org Admin can't reach their own
    account through /users/{id}/profile (self-edit is blocked there) and
    a Super Admin can't reach it either (that endpoint only looks within
    the caller's own org, which for platform staff is the internal
    platform org, not this customer's). This is that missing path,
    scoped to exactly one target: whichever user GET /orgs resolved as
    this org's admin_id. Every field is optional and left alone when
    omitted; password resets must_change_password so the admin is forced
    to pick their own on next login, same as a fresh invite."""
    name: str | None = Field(default=None, min_length=1, max_length=200)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8)


class OrgProfileUpdateRequest(BaseModel):
    """The Org Settings page's own self-service edit — an Org Admin's org,
    not the platform's. Deliberately a different, smaller field set than
    OrgUpdateRequest above: no plan or user_limit here — those stay
    Super-Admin-only, changed from the Organizations page, not from
    inside the org itself. allowed_domains IS editable here (an Org
    Admin can restrict/relax who can join their own org), on top of
    staying Super-Admin-editable from the Organizations page."""
    name: str | None = Field(default=None, min_length=2, max_length=200)
    slug: str | None = Field(default=None, min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")
    industry: str | None = None
    timezone: str | None = None
    contact_email: EmailStr | None = None
    brand_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    allow_custom_username: bool | None = None
    # [] clears the restriction back to "no restriction" — same
    # empty-list-clears convention used elsewhere on this model
    # (PlatformSettingsUpdateRequest.brand_features, etc.). None (omitted)
    # leaves the existing list untouched.
    allowed_domains: list[str] | None = None
    default_module_points: int | None = Field(default=None, ge=0, le=100_000)
    default_course_points: int | None = Field(default=None, ge=0, le=100_000)
    default_perfect_quiz_points: int | None = Field(default=None, ge=0, le=100_000)
    referral_points: int | None = Field(default=None, ge=0, le=100_000)
    # This org's own Razorpay account — see Org model's docstring. None
    # (omitted) leaves the existing value alone, same convention as
    # PlatformSettingsUpdateRequest's own razorpay_* fields; there's no
    # separate "clear" signal, since an Org Admin clearing it just means
    # pasting in blank values, which the frontend sends as "".
    razorpay_key_id: str | None = None
    razorpay_key_secret: str | None = None
    razorpay_webhook_secret: str | None = None
    # This org's own GST/billing details — "Billed to" on its own
    # subscription invoice (billing.py's get_my_org_payment_invoice). See
    # Org model's docstring; all optional, same no-separate-clear-signal
    # convention as the Razorpay fields just above.
    gstin: str | None = None
    billing_address: str | None = None
    city: str | None = None
    pincode: str | None = None
    country: str | None = None
    billing_state: str | None = None
    # This org's own Live Classes provider credentials — None (omitted)
    # leaves the existing value alone, same convention as the Razorpay
    # fields above.
    bbb_server_url: str | None = None
    bbb_shared_secret: str | None = None
    zoom_account_id: str | None = None
    zoom_client_id: str | None = None
    zoom_client_secret: str | None = None


class PlatformSettingsOut(BaseModel):
    allow_self_serve_signup: bool
    maintenance_mode: bool
    debug_mode: bool
    trial_days: int
    price_starter_monthly: int
    price_growth_monthly: int
    price_enterprise_monthly: int
    # Per-plan overrides shown/edited alongside pricing — None means
    # "not customized, using the built-in default" (see PlatformSettings
    # model's docstring on these columns and plan_limits_service). The
    # frontend shows the built-in default as the field's placeholder
    # when one of these is None, same pattern as price_*_monthly's own
    # "placeholder=0" convention.
    user_limit_free: int | None = None
    user_limit_starter: int | None = None
    user_limit_growth: int | None = None
    user_limit_enterprise: int | None = None
    course_limit_free: int | None = None
    course_limit_starter: int | None = None
    course_limit_growth: int | None = None
    course_limit_enterprise: int | None = None
    razorpay_key_id: str | None = None
    # Seller details for the subscription GST invoice — see
    # PlatformSettings model's docstring. None/unconfigured still
    # produces an invoice, just without a GSTIN/tax line.
    company_legal_name: str | None = None
    company_address: str | None = None
    company_city: str | None = None
    company_pincode: str | None = None
    company_gstin: str | None = None
    company_country: str | None = None
    company_state: str | None = None
    # Shown on the Platform Settings page as a plain contact line —
    # nothing else reads this yet.
    support_email: str | None = None
    # Whether GST/a gateway-fee surcharge are actually added at checkout
    # right now — see PlatformSettings.gst_enabled's docstring. Both
    # default OFF, so a plan's monthly_price IS the total charged until
    # a Super Admin turns one of these on.
    gst_enabled: bool = False
    gst_rate_percent: int = 18
    gateway_fee_enabled: bool = False
    gateway_fee_percent: float = 0.0
    hsn_sac_code: str = "998316"
    # None = not configured yet, i.e. "show every country" — see the
    # model column's docstring. Never empty-list-as-sentinel: an empty
    # list here would mean "Super Admin picked zero countries", which
    # the update endpoint also treats as "clear back to unrestricted"
    # rather than actually storing [].
    allowed_countries: list[str] | None = None
    # Secrets themselves never round-trip back to the browser — only
    # whether one is currently set, same spirit as an SMTP password field
    # that shows a filled/empty dot rather than the value. Computed by the
    # endpoint from the row, not stored as its own column.
    razorpay_key_secret_set: bool = False
    razorpay_webhook_secret_set: bool = False

    # --- Branding (also exposed, publicly, via PlatformStatusOut.branding
    # — this copy here is the Super-Admin-only editable view; see
    # PlatformSettings model's docstring for the null-vs-configured rule
    # every one of these follows) ---
    brand_name: str | None = None
    brand_logo_url: str | None = None
    brand_logo_key: str | None = Field(default=None, exclude=True)
    brand_panel_position: str = "left"
    brand_tagline: str | None = None
    brand_features: list[str] | None = None
    brand_copyright: str | None = None
    show_brand_panel_on_register: bool = False
    login_headline: str | None = None
    login_subtext: str | None = None
    login_email_label: str | None = None
    login_email_placeholder: str | None = None
    login_password_label: str | None = None
    login_password_placeholder: str | None = None
    login_button_text: str | None = None
    login_footer_prompt: str | None = None
    login_footer_link_text: str | None = None
    register_org_headline: str | None = None
    register_org_subtext: str | None = None
    register_org_button_text: str | None = None
    register_user_headline: str | None = None
    register_user_subtext: str | None = None
    register_user_button_text: str | None = None
    register_footer_prompt: str | None = None
    register_footer_link_text: str | None = None

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _resolve_brand_logo_url(self):
        if self.brand_logo_key:
            self.brand_logo_url = storage_service.presigned_get_url(self.brand_logo_key)
        return self


class PlatformSettingsUpdateRequest(BaseModel):
    # All optional and merged server-side (only a field that's actually
    # present gets written) — each tab's save only touches its own
    # field(s), so one doesn't clobber whatever another tab last set.
    allow_self_serve_signup: bool | None = None
    maintenance_mode: bool | None = None
    debug_mode: bool | None = None
    trial_days: int | None = Field(default=None, ge=1)
    price_starter_monthly: int | None = Field(default=None, ge=0)
    price_growth_monthly: int | None = Field(default=None, ge=0)
    price_enterprise_monthly: int | None = Field(default=None, ge=0)
    # Clearing a plan's override back to the built-in default is done by
    # sending 0 here (never left out, which the merge-only PATCH would
    # just ignore) — update_platform_settings below treats 0 as "clear to
    # NULL", same reasoning allowed_countries=[] uses for its own
    # clear-vs-ignore distinction.
    user_limit_free: int | None = Field(default=None, ge=0)
    user_limit_starter: int | None = Field(default=None, ge=0)
    user_limit_growth: int | None = Field(default=None, ge=0)
    user_limit_enterprise: int | None = Field(default=None, ge=0)
    course_limit_free: int | None = Field(default=None, ge=0)
    course_limit_starter: int | None = Field(default=None, ge=0)
    course_limit_growth: int | None = Field(default=None, ge=0)
    course_limit_enterprise: int | None = Field(default=None, ge=0)
    razorpay_key_id: str | None = None
    razorpay_key_secret: str | None = None
    razorpay_webhook_secret: str | None = None
    # None is left alone (no key present in the PATCH body); [] is how
    # the frontend asks to clear the restriction back to "show every
    # country" — see update_platform_settings.
    allowed_countries: list[str] | None = None
    company_legal_name: str | None = None
    company_address: str | None = None
    company_city: str | None = None
    company_pincode: str | None = None
    company_gstin: str | None = None
    company_country: str | None = None
    company_state: str | None = None
    support_email: str | None = None
    gst_enabled: bool | None = None
    gst_rate_percent: int | None = Field(default=None, ge=0, le=100)
    gateway_fee_enabled: bool | None = None
    gateway_fee_percent: float | None = Field(default=None, ge=0, le=100)
    hsn_sac_code: str | None = None

    # --- Branding — see PlatformSettings model's docstring. brand_logo_key
    # is deliberately NOT here: the logo has its own dedicated upload/
    # delete endpoints (same pattern as an org's own logo), never set via
    # this general PATCH.
    brand_name: str | None = None
    brand_panel_position: str | None = None
    brand_tagline: str | None = None
    # None leaves the list alone; [] clears it back to "use the default
    # 3 bullets" — same empty-list-clears convention as allowed_countries.
    brand_features: list[str] | None = None
    brand_copyright: str | None = None
    show_brand_panel_on_register: bool | None = None
    login_headline: str | None = None
    login_subtext: str | None = None
    login_email_label: str | None = None
    login_email_placeholder: str | None = None
    login_password_label: str | None = None
    login_password_placeholder: str | None = None
    login_button_text: str | None = None
    login_footer_prompt: str | None = None
    login_footer_link_text: str | None = None
    register_org_headline: str | None = None
    register_org_subtext: str | None = None
    register_org_button_text: str | None = None
    register_user_headline: str | None = None
    register_user_subtext: str | None = None
    register_user_button_text: str | None = None
    register_footer_prompt: str | None = None
    register_footer_link_text: str | None = None

    @field_validator("brand_panel_position")
    @classmethod
    def _valid_position(cls, v: str | None) -> str | None:
        if v is not None and v not in ("left", "right"):
            raise ValueError("brand_panel_position must be 'left' or 'right'")
        return v


class BrandingOut(BaseModel):
    """The subset of PlatformSettings' branding fields the PUBLIC,
    unauthenticated /login and /register pages need, before anyone has
    signed in — see PlatformStatusOut below. Every field here pairs with
    a hardcoded fallback on the frontend equal to today's literal copy,
    so an unconfigured platform (every field None/default) looks
    EXACTLY like it did before this feature existed."""
    brand_name: str | None = None
    brand_logo_url: str | None = None
    brand_panel_position: str = "left"
    brand_tagline: str | None = None
    brand_features: list[str] | None = None
    brand_copyright: str | None = None
    show_brand_panel_on_register: bool = False
    login_headline: str | None = None
    login_subtext: str | None = None
    login_email_label: str | None = None
    login_email_placeholder: str | None = None
    login_password_label: str | None = None
    login_password_placeholder: str | None = None
    login_button_text: str | None = None
    login_footer_prompt: str | None = None
    login_footer_link_text: str | None = None
    register_org_headline: str | None = None
    register_org_subtext: str | None = None
    register_org_button_text: str | None = None
    register_user_headline: str | None = None
    register_user_subtext: str | None = None
    register_user_button_text: str | None = None
    register_footer_prompt: str | None = None
    register_footer_link_text: str | None = None


class PlatformStatusOut(BaseModel):
    """What app/main.py's public, unauthenticated /platform-status
    exposes — just enough for the frontend to decide whether to show the
    maintenance page / debug bar before anyone has even logged in, plus
    the Country dropdown's options for the public registration form.
    Deliberately a SEPARATE, narrower schema from PlatformSettingsOut:
    this endpoint has no auth at all, so nothing else on that row
    (allow_self_serve_signup, say) belongs in it."""
    maintenance_mode: bool
    debug_mode: bool
    countries: list[str] = []
    # Login/register page text + logo — public precisely because those
    # pages render before anyone has signed in. See BrandingOut's
    # docstring on why every field there is safe to expose unauthenticated
    # (plain display copy, never a secret).
    branding: BrandingOut = BrandingOut()


class ActivateLicenseRequest(BaseModel):
    """Super Admin's manual override on the Pilots tab — activates a
    trial/expired org without a Razorpay payment. See orgs.py's
    activate_license; deliberately writes no OrgPayment row, which is how
    the Pilots tab tells "Super Admin activated this" apart from "this org
    paid via Razorpay"."""
    plan: OrgPlan = OrgPlan.STARTER
    user_limit: int | None = Field(default=None, ge=1)
    course_limit: int | None = Field(default=None, ge=1)


class SuperAdminOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str

    class Config:
        from_attributes = True


class TableCopyReportOut(BaseModel):
    """One row of the Super Admin "Create schema" action's per-table
    report — see tenant_schema_service.SchemaProvisionOutcome. Mirrors
    exactly what the CLI scripts print to the terminal (table name,
    source/target row counts, OK/MISMATCH), just structured for the UI
    instead of plain text."""
    table_name: str
    source_count: int
    target_count: int
    ok: bool


class SchemaProvisionResultOut(BaseModel):
    """Response of POST /orgs/{org_id}/provision-schema. `org` reflects
    the org's state AFTER the action (schema_status READY on success,
    FAILED on failure, status/suspension_reason restored either way —
    see tenant_schema_service.provision_org_schema). `tables` is empty
    when the failure happened before phase 2 ever ran (e.g. the Alembic
    head couldn't be resolved) — check `error` for that case."""
    ok: bool
    org: OrgOut
    tables: list[TableCopyReportOut] = []
    error: str | None = None


# --- Organization Settings → Branding --------------------------------
# See org_branding_service.py's module docstring for scope (settings-UI
# only for now, nothing here is wired into actual rendering yet).

LogoDarkMode = Literal["as_is", "white", "white_box", "custom"]
FaviconSource = Literal["logo", "sign_in_pattern", "custom"]
MenuFooterDisplay = Literal["logo", "text"]
BannerPanelPosition = Literal["left", "right"]
PatternChoice = Literal["squares", "tractor", "truck", "bus", "car", "healthcare"]
PatternStyle = Literal["large_single", "small_repeated", "words"]
PatternMovement = Literal["still", "twinkle", "moving"]
# Every upload slot this Branding page has — see org_branding_service.
# BRANDING_UPLOAD_SLOTS for which Org column + validator each maps to.
BrandingUploadSlot = Literal[
    "logo_dark", "favicon", "custom_font",
    "sign_in_banner", "sign_in_banner_phone",
    "registration_banner", "registration_banner_phone",
]


class OrgBrandingOut(BaseModel):
    portal_brand_color: str
    portal_button_color: str
    portal_logo_dark_mode: LogoDarkMode
    portal_logo_dark_url: str | None = None
    portal_banner_panel_position: BannerPanelPosition
    portal_show_banner_on_registration: bool
    portal_favicon_source: FaviconSource
    portal_favicon_url: str | None = None
    portal_text_size_admin: int
    portal_text_size_learner: int
    portal_font_choice: str
    portal_custom_font_url: str | None = None
    portal_menu_footer_display: MenuFooterDisplay
    portal_menu_logo_size: int
    portal_footer_copyright_enabled: bool
    portal_footer_copyright_text: str
    portal_sign_in_heading: str
    portal_sign_in_subtext: str
    portal_sign_in_banner_headline: str
    portal_sign_in_banner_message: str
    portal_sign_in_banner_image_url: str | None = None
    portal_sign_in_banner_image_phone_url: str | None = None
    portal_registration_same_as_sign_in: bool
    portal_registration_heading: str
    portal_registration_subtext: str
    portal_registration_banner_headline: str
    portal_registration_banner_message: str
    portal_registration_banner_image_url: str | None = None
    portal_registration_banner_image_phone_url: str | None = None
    portal_pattern_choice: PatternChoice
    portal_pattern_style: PatternStyle
    portal_pattern_movement: PatternMovement
    portal_pattern_words: str
    portal_pattern_text_around_wheels: str
    portal_pattern_text_middle_of_wheels: str

    class Config:
        from_attributes = True


class OrgBrandingUpdateRequest(BaseModel):
    """Every field optional — omitted means "leave as-is", same
    no-separate-clear-signal convention as OrgProfileUpdateRequest."""
    portal_brand_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    portal_button_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    portal_logo_dark_mode: LogoDarkMode | None = None
    portal_banner_panel_position: BannerPanelPosition | None = None
    portal_show_banner_on_registration: bool | None = None
    portal_favicon_source: FaviconSource | None = None
    portal_text_size_admin: int | None = Field(default=None, ge=10, le=24)
    portal_text_size_learner: int | None = Field(default=None, ge=10, le=24)
    portal_font_choice: str | None = None
    portal_menu_footer_display: MenuFooterDisplay | None = None
    portal_menu_logo_size: int | None = Field(default=None, ge=0, le=200)
    portal_footer_copyright_enabled: bool | None = None
    portal_footer_copyright_text: str | None = Field(default=None, max_length=300)
    portal_sign_in_heading: str | None = Field(default=None, max_length=200)
    portal_sign_in_subtext: str | None = Field(default=None, max_length=500)
    portal_sign_in_banner_headline: str | None = Field(default=None, max_length=200)
    portal_sign_in_banner_message: str | None = Field(default=None, max_length=500)
    portal_registration_same_as_sign_in: bool | None = None
    portal_registration_heading: str | None = Field(default=None, max_length=200)
    portal_registration_subtext: str | None = Field(default=None, max_length=500)
    portal_registration_banner_headline: str | None = Field(default=None, max_length=200)
    portal_registration_banner_message: str | None = Field(default=None, max_length=500)
    portal_pattern_choice: PatternChoice | None = None
    portal_pattern_style: PatternStyle | None = None
    portal_pattern_movement: PatternMovement | None = None
    portal_pattern_words: str | None = Field(default=None, max_length=2000)
    portal_pattern_text_around_wheels: str | None = Field(default=None, max_length=100)
    portal_pattern_text_middle_of_wheels: str | None = Field(default=None, max_length=100)
