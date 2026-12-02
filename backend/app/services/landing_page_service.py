"""Helpers shared by the admin builder and public-page endpoints in
app/api/v1/landing_page.py. See app/models/landing_page.py's docstring
for the "_key" -> "_url" convention this module resolves."""
import bleach
from bleach.css_sanitizer import CSSSanitizer

from app.services import storage_service

MAX_SECTIONS_PER_ORG = 40

# What the TinyMCE-backed heading/subheading editor (and the "code"
# button's raw-HTML entry) can actually produce — see TextStyle.html in
# frontend/components/landing-page/section-renderer.tsx. "style" is
# allowed on every tag since that's the whole point of the inline-CSS
# editing the frontend advertises (font size/color/alignment are all
# written as inline style attributes, not separate HTML attributes) —
# bleach drops the whole style attribute's value unless a CSSSanitizer
# tells it which properties are fine, hence the property allowlist below.
# Deliberately leaves out anything that could escape the text block's own
# box (position, z-index, display, float, overflow...) — an admin editing
# their own heading has no reason to need those, and allowing them would
# let a section's "heading" cover or break the rest of the page.
_ALLOWED_HTML_TAGS = [
    "p", "br", "b", "strong", "i", "em", "u", "s", "span", "div",
    "ul", "ol", "li", "a", "h1", "h2", "h3", "h4", "h5", "h6",
    "blockquote", "pre", "code",
]
_ALLOWED_HTML_ATTRS = {"*": ["style", "class"], "a": ["href", "target", "rel"]}
_ALLOWED_PROTOCOLS = ["http", "https", "mailto"]
_ALLOWED_CSS_PROPERTIES = [
    "color", "background-color", "font-size", "font-weight", "font-style",
    "text-decoration", "text-align", "text-transform", "line-height",
    "letter-spacing", "padding", "padding-top", "padding-bottom", "padding-left", "padding-right",
    "margin", "margin-top", "margin-bottom", "margin-left", "margin-right",
    "border-radius", "list-style-type",
]
_css_sanitizer = CSSSanitizer(allowed_css_properties=_ALLOWED_CSS_PROPERTIES)


def sanitize_html_fields(data):
    """Walks a section's free-form `data` the same way resolve_image_urls
    does, and runs bleach over every string found under a key literally
    named "html" — the one place rich/raw HTML can end up in a section
    (TextStyle.html, for any heading/subheading edited as rich text).
    Strips <script>, event-handler attributes (onclick, etc.), javascript:
    URLs and any tag/attribute outside the allowlist above, while keeping
    ordinary formatting (and inline styles) intact.

    This runs server-side, on write (see landing_page.py's add/update
    section endpoints) rather than only client-side in the builder,
    because the builder's own TinyMCE isn't the only way `data` can be
    written — a section's data is unvalidated-beyond-size-and-type JSON,
    so anyone with an Org Admin's credentials (or a bug elsewhere in the
    frontend) could otherwise PATCH arbitrary HTML straight through the
    API. Sanitizing once here, at the only door into the database, means
    every reader (the admin builder's preview and the public page alike)
    can just trust whatever's already stored."""
    if isinstance(data, dict):
        cleaned = {}
        for key, value in data.items():
            if key == "html" and isinstance(value, str):
                cleaned[key] = bleach.clean(
                    value, tags=_ALLOWED_HTML_TAGS, attributes=_ALLOWED_HTML_ATTRS,
                    protocols=_ALLOWED_PROTOCOLS, css_sanitizer=_css_sanitizer, strip=True,
                )
            else:
                cleaned[key] = sanitize_html_fields(value)
        return cleaned
    if isinstance(data, list):
        return [sanitize_html_fields(item) for item in data]
    return data
# A generous ceiling on one section's `data` JSON, just to stop an
# abusive payload (not a real content limit — a gallery with a sane
# number of images or a long FAQ won't get close to this).
MAX_SECTION_DATA_BYTES = 200_000


def resolve_image_urls(data):
    """Walks a section's free-form `data` (dicts/lists of dicts, however
    deeply nested — gallery images, team members, testimonials all carry
    their own image field this way) and adds a freshly-presigned
    "<field>_url" next to every "<field>_key" it finds, mirroring the
    key-stored/URL-resolved-on-read pattern Org.logo_key and
    PlatformSettings.brand_logo_key already use for their one logo slot
    — generalized here since a section's shape isn't fixed.

    Two passes, deliberately: a section's own stored `data` can already
    contain a stale "<field>_url" sibling sitting right next to
    "<field>_key" (the builder's own edit form round-trips whatever `_url`
    it was last given back into the PATCH body, since it doesn't know
    which fields are which — see ImageField in the builder page). Postgres
    JSONB does not preserve key order, so that stale literal "_url" could
    just as easily be visited AFTER its "_key" sibling in dict iteration
    as before it; a single pass that overwrites resolved[url_field] while
    copying would then have that fresh overwrite immediately clobbered by
    the later, stale plain copy. Copying every key first and only then
    overwriting every "_url" derived from a "_key" guarantees the freshly
    presigned URL always wins, regardless of the stored order."""
    if isinstance(data, dict):
        resolved = {key: resolve_image_urls(value) for key, value in data.items()}
        for key, value in data.items():
            if key.endswith("_key") and isinstance(value, str) and value:
                url_field = key[: -len("_key")] + "_url"
                resolved[url_field] = storage_service.presigned_get_url(value)
        return resolved
    if isinstance(data, list):
        return [resolve_image_urls(item) for item in data]
    return data
