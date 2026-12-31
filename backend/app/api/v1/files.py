import mimetypes

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.services import storage_service

router = APIRouter(prefix="/api/v1/files", tags=["files"])


@router.get("/{key:path}")
async def get_file(key: str, download: int = 0, mime: str | None = None, name: str | None = None):
    """Serves one object out of local disk storage (storage_service.py's
    fallback backend, active whenever R2_ENDPOINT_URL is unset) by its
    key. This route only ever gets hit while local storage is active —
    with R2 configured, presigned_get_url() hands back a real R2 URL
    instead and nothing points here.

    ?mime=...&name=... (set by presigned_get_url() whenever the caller
    knows the real content type/filename) take priority over guessing
    from the key itself: a content-addressed filedir/xx/yy/<sha256> key
    has no file extension, so mimetypes.guess_type(key) always misses
    and falls back to application/octet-stream — which most browsers
    refuse to render inline and save instead, regardless of
    Content-Disposition. That fallback only still fires for an older/
    unknown caller that didn't pass ?mime.

    ?download=1 (set by presigned_get_url(..., force_download=True))
    makes Content-Disposition "attachment" so the browser saves the
    file instead of rendering it inline — the "Download" link next to
    an otherwise plain "Open" one, e.g. for a learner's FILE_UPLOAD
    submission on the admin Attempts & Submissions screen. Without it,
    Content-Disposition is "inline" (with the real filename, if known)
    so "Open" actually opens the file in the browser/new tab.

    Not auth-gated: a key is a content-addressed filedir/xx/yy/<sha256>
    path (see storage_service._content_key) — unguessable in practice,
    the same trust model as a short-lived S3 presigned URL (anyone with
    the link can view it, just without an expiry). That's an acceptable
    floor for the zero-setup local fallback; configure R2 for real
    expiring links.
    """
    data = storage_service.get_bytes(key)
    if data is None:
        raise HTTPException(status_code=404, detail="File not found")
    content_type = mime or mimetypes.guess_type(key)[0] or "application/octet-stream"
    kind = "attachment" if download else "inline"
    disposition = f'{kind}; filename="{name}"' if name else kind
    return Response(content=data, media_type=content_type, headers={"Content-Disposition": disposition})
