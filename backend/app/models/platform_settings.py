import uuid

from sqlalchemy import ARRAY, Boolean, Float, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

SINGLETON_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")


class PlatformSettings(Base):
    """
    Exactly one row ever exists (id is a fixed constant — see
    SINGLETON_ID). Platform-wide switches that aren't tied to any one
    org live here, e.g. whether the public /register form is open at
    all. Super-admin only.
    """
    __tablename__ = "platform_settings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=lambda: SINGLETON_ID)
    allow_self_serve_signup: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Locks every non-Super-Admin out of the API (see deps._validate_token)
    # and shows them a maintenance page instead — Super Admin can keep
    # working (and log in) the whole time. Site-wide, not per-org.
    maintenance_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # Moodle-style developer debug mode: while on, an unhandled server
    # error returns its real exception detail instead of a generic
    # message (see main.py's exception handler), and the frontend shows
    # it — plus any failed request — in a banner above the page header.
    # Meant to be switched on briefly while chasing an issue, not left on.
    debug_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # --- Licensing (billing.py, orgs.py's Pilots endpoints) ---
    # How long a self-registered org's free trial lasts before deps.py's
    # lazy check auto-suspends it (reason="trial_expired"). Only affects
    # orgs created through /auth/register; Super Admin creating an org
    # from the Organizations page starts it ACTIVE with no trial at all.
    trial_days: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    # Monthly price per plan, in paise (smallest INR unit — same
    # convention Razorpay itself uses for `amount`) so there's never a
    # float-rounding question. 0 = that plan isn't sold via self-checkout
    # (still assignable manually from Organizations/Pilots).
    price_starter_monthly: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    price_growth_monthly: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    price_enterprise_monthly: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # Per-plan seat/course quota overrides — same null-vs-configured
    # convention as the branding fields further down: NULL means "Super
    # Admin hasn't customized this plan's limit", so
    # plan_limits_service.get_user_limit/get_course_limit falls back to
    # the hardcoded PLAN_USER_LIMITS/PLAN_COURSE_LIMITS default for that
    # plan (app/models/org.py) rather than treating NULL as "unlimited".
    # Course limit is nullable in the same sense Org.course_limit is —
    # a Super Admin can still set a plan's course limit to "unlimited" by
    # typing it where the frontend offers that, same as per-org overrides
    # already allow today (orgs.py's update_org/activate_license).
    user_limit_free: Mapped[int | None] = mapped_column(Integer, nullable=True)
    user_limit_starter: Mapped[int | None] = mapped_column(Integer, nullable=True)
    user_limit_growth: Mapped[int | None] = mapped_column(Integer, nullable=True)
    user_limit_enterprise: Mapped[int | None] = mapped_column(Integer, nullable=True)
    course_limit_free: Mapped[int | None] = mapped_column(Integer, nullable=True)
    course_limit_starter: Mapped[int | None] = mapped_column(Integer, nullable=True)
    course_limit_growth: Mapped[int | None] = mapped_column(Integer, nullable=True)
    course_limit_enterprise: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Razorpay credentials. key_id is public (the frontend checkout widget
    # needs it) and is returned by GET /billing/pricing; key_secret is
    # used only server-side (order creation, signature/webhook
    # verification) and must never appear in any response — see
    # PlatformSettingsOut vs the admin-only schema in schemas/org.py.
    razorpay_key_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    razorpay_key_secret: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # Razorpay's webhook signing secret (separate from the API key
    # secret above — set when you add the webhook URL in the Razorpay
    # dashboard). Verifies POST /billing/webhook/razorpay really came
    # from Razorpay before trusting it to activate an org.
    razorpay_webhook_secret: Mapped[str | None] = mapped_column(String(200), nullable=True)

    # --- Registration form ---
    # The Super-Admin-curated subset of app.core.countries.ALL_COUNTRIES
    # shown in the public user-registration form's Country dropdown.
    # NULL (the default — nobody's configured this yet) means "no
    # restriction": every endpoint that reads this falls back to the
    # full ALL_COUNTRIES list, so an unconfigured platform shows every
    # country rather than an empty dropdown.
    allowed_countries: Mapped[list[str] | None] = mapped_column(ARRAY(String), nullable=True)

    # --- Seller details for the subscription GST invoice (billing.py's
    # get_my_org_payment_invoice) — Platform Settings ▸ Billing, Super
    # Admin only. None/unconfigured still produces an invoice (seller
    # name falls back to "Riosmart" in invoice_service), just without a
    # GSTIN/tax line, since there's nothing legally defensible to show
    # until a Super Admin fills these in.
    company_legal_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # company_address is the street/location line; city/pincode are
    # separate so the invoice shows a proper multi-line address instead
    # of relying on one admin to type everything into one field.
    company_address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    company_city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    company_pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    company_gstin: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # Full country name, from the same app.core.countries.ALL_COUNTRIES
    # list the registration form's dropdown uses (not restricted to
    # allowed_countries above — that subset is for what USERS may
    # register with, this is just the platform operator's own address).
    # State (below) only means anything, and is only shown on the Seller
    # Details form, when this is "India".
    company_country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Full state name, e.g. "Delhi" — compared against Org.billing_state
    # (case-insensitively) to decide CGST+SGST (same state) vs IGST
    # (different/unknown state) on an org's invoice. Only collected when
    # company_country is India; outside India this is left null and the
    # comparison above naturally falls through to IGST.
    company_state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Shown wherever the platform needs to give a customer/learner a way
    # to reach Riosmart itself — currently just a plain contact line on
    # Platform Settings; nothing else reads this yet.
    support_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Whole-percent GST slab (5/12/18/28 are India's actual slabs),
    # ADDED ON TOP of a plan's price at checkout time when gst_enabled is
    # on — e.g. a ₹1999 plan with GST on becomes ₹1999 + 18% charged, not
    # ₹1999 split into a lower taxable value. gst_enabled defaults OFF:
    # until a Super Admin turns it on, checkout charges exactly the plan
    # price and every invoice's GST line reads "—", never a computed
    # amount. Once a payment goes through, its own OrgPayment.gst_amount
    # is what the invoice shows forever after — changing this rate later
    # never rewrites a past invoice.
    gst_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gst_rate_percent: Mapped[int] = mapped_column(Integer, default=18, nullable=False)
    # Same shape as GST just above, but for a payment-gateway surcharge
    # instead of tax — also added on top at checkout, also OFF by
    # default, also locked into OrgPayment.gateway_fee_amount once
    # charged. A float (not whole-percent like GST) since a real gateway
    # surcharge is rarely a round number (e.g. 2.36%).
    gateway_fee_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gateway_fee_percent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    # SAC code for the invoice's line item. 998316 ("IT infrastructure &
    # software support services") is a reasonable generic default for a
    # SaaS subscription, but a Super Admin/accountant should confirm the
    # correct code for Riosmart's own GST registration rather than
    # trusting this blindly.
    hsn_sac_code: Mapped[str] = mapped_column(String(20), default="998316", nullable=False)

    # Live Classes' BBB/Zoom credentials live on Org (app/models/org.py),
    # not here — each org runs its own live classes under its own
    # BBB server/Zoom account, same reasoning as Org.razorpay_* vs. this
    # table's own razorpay_* fields above.

    # --- Branding: the public /login and /register pages, before anyone
    # has signed in, so these are read through the PUBLIC /platform-status
    # endpoint (see PlatformStatusOut's BrandingOut), never the
    # Super-Admin-only GET above. Every field here is nullable and ALWAYS
    # paired with a hardcoded fallback on the frontend equal to today's
    # literal copy — None means "Super Admin hasn't customized this yet",
    # not "show a blank". This is the same null-vs-configured convention
    # as allowed_countries above, just applied to text instead of a list.
    brand_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Same dedup-ledger upload pattern as Org.logo_key (storage_service,
    # component="platform") — one slot, re-uploading replaces it. Shown
    # in place of the "S" badge on the brand panel when set.
    brand_logo_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # "left" (today's layout: dark brand panel on the left, the form on
    # the right) or "right" — applies to both /login and /register.
    # Not nullable: there's always a real, current layout, so this
    # isn't a null-vs-configured field like the others on this model.
    brand_panel_position: Mapped[str] = mapped_column(String(10), default="left", nullable=False)
    brand_tagline: Mapped[str | None] = mapped_column(String(300), nullable=True)
    brand_features: Mapped[list[str] | None] = mapped_column(ARRAY(String), nullable=True)
    brand_copyright: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # /register has never had a brand panel at all (it's always been a
    # single centered column) — default OFF so turning this schema on
    # doesn't change anyone's existing register page until a Super Admin
    # deliberately opts in.
    show_brand_panel_on_register: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    login_headline: Mapped[str | None] = mapped_column(String(100), nullable=True)
    login_subtext: Mapped[str | None] = mapped_column(String(300), nullable=True)
    login_email_label: Mapped[str | None] = mapped_column(String(50), nullable=True)
    login_email_placeholder: Mapped[str | None] = mapped_column(String(100), nullable=True)
    login_password_label: Mapped[str | None] = mapped_column(String(50), nullable=True)
    login_password_placeholder: Mapped[str | None] = mapped_column(String(100), nullable=True)
    login_button_text: Mapped[str | None] = mapped_column(String(50), nullable=True)
    login_footer_prompt: Mapped[str | None] = mapped_column(String(100), nullable=True)
    login_footer_link_text: Mapped[str | None] = mapped_column(String(100), nullable=True)

    register_org_headline: Mapped[str | None] = mapped_column(String(100), nullable=True)
    register_org_subtext: Mapped[str | None] = mapped_column(String(300), nullable=True)
    register_org_button_text: Mapped[str | None] = mapped_column(String(50), nullable=True)
    register_user_headline: Mapped[str | None] = mapped_column(String(100), nullable=True)
    register_user_subtext: Mapped[str | None] = mapped_column(String(300), nullable=True)
    register_user_button_text: Mapped[str | None] = mapped_column(String(50), nullable=True)
    register_footer_prompt: Mapped[str | None] = mapped_column(String(100), nullable=True)
    register_footer_link_text: Mapped[str | None] = mapped_column(String(100), nullable=True)
