"""Helpers shared by the admin builder and public-page endpoints in
app/api/v1/landing_page.py. See app/models/landing_page.py's docstring
for the "_key" -> "_url" convention this module resolves."""
from app.services import storage_service

MAX_SECTIONS_PER_ORG = 40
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
    — generalized here since a section's shape isn't fixed."""
    if isinstance(data, dict):
        resolved = {}
        for key, value in data.items():
            resolved[key] = resolve_image_urls(value)
            if key.endswith("_key") and isinstance(value, str) and value:
                url_field = key[: -len("_key")] + "_url"
                resolved[url_field] = storage_service.presigned_get_url(value)
        return resolved
    if isinstance(data, list):
        return [resolve_image_urls(item) for item in data]
    return data
