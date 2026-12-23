"""Small shared error-shaping helpers for API routes.

FastAPI's `detail` on an HTTPException can be any JSON-serializable
value, not just a string — the frontend's api-client.ts already handles
both shapes (a plain string, or an object with message/code). This is
used for one specific case so far: a plan-limit error (CourseLimitReached,
invite_service.SeatLimitReached) needs to be distinguishable from an
ordinary validation error, so the frontend can show an "Upgrade Plan"
CTA instead of just the error text. Every other `except ValueError` in
this codebase keeps raising a plain string detail — only a genuine
plan-limit hit uses this.
"""
from fastapi import HTTPException


def plan_limit_exception(message: str) -> HTTPException:
    """A 400 whose detail carries a machine-readable code alongside the
    human-readable message — see this module's docstring. Keep the
    `code` value in sync with the frontend's PLAN_LIMIT_ERROR_CODE
    constant (lib/api-client.ts)."""
    return HTTPException(status_code=400, detail={"message": message, "code": "plan_limit_reached"})
