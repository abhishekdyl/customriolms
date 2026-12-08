from datetime import datetime, timezone

from fastapi import Depends, Header, HTTPException, Query, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import tenancy
from app.core.database import get_db
from app.core.security import decode_token
from app.core.session import is_session_active
from app.models.org import Org, OrgStatus
from app.models.platform_settings import SINGLETON_ID, PlatformSettings
from app.models.user import RoleName, User, UserStatus
from app.services import permission_service

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    return await _validate_token(token, db)


async def get_current_user_allow_trial_suspended(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Same as get_current_user, except an org suspended for
    suspension_reason="trial_expired" is let through instead of 403ing —
    used only by /auth/me (so the trial-ended upgrade screen can read the
    org's own status) and billing.py's endpoints (so a suspended org can
    actually pay its way back to ACTIVE). A MANUALLY suspended org is
    still blocked here exactly like every other endpoint — this never
    widens that case, only the trial one."""
    return await _validate_token(token, db, allow_trial_suspended=True)


async def get_current_user_via_header_or_query(
    authorization: str | None = Header(default=None),
    token: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Same validation as get_current_user, but also accepts the token as a
    ?token= query param. Only for routes an <iframe>/<video> loads as a
    plain browser navigation — there's no way to attach an Authorization
    header to that, so the token has to travel in the URL instead. Never
    use this for anything else; a URL (and its query string) ends up in
    logs and browser history, which an auth header doesn't."""
    bearer = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None
    resolved = bearer or token
    if not resolved:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return await _validate_token(resolved, db)


async def get_optional_user_via_header_or_query(
    authorization: str | None = Header(default=None),
    token: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """Same as get_current_user_via_header_or_query, but returns None
    instead of 401ing when NO token was supplied at all — for a route a
    SCORM package's OWN relative asset requests hit (its
    <script src=...>, <link href=...>, <img src=...>, an XHR/fetch its
    JS makes for another file in the package), not just the one
    top-level <iframe src=...> navigation.

    Only the top-level navigation can carry the ?token= query param in
    the first place: the browser resolves every *relative* URL the
    served HTML/CSS/JS references against the current page's URL, and
    per the URL spec a relative path reference does NOT inherit the
    base URL's query string — so "assets/script.js" from a page loaded
    at ".../index.html?token=XYZ" is requested as
    ".../assets/script.js" with no token at all, however the package
    links it. Treating a MISSING token as "no user" rather than a 401 is
    what lets those sub-resource requests through (the caller still
    checks module.type == SCORM and resolves the file strictly by
    org_id/module_id/path — all UUIDs — which is the same trust level a
    presigned R2 URL already gets for a WATCH/READ module's file_url,
    see storage_service).

    A token that WAS supplied but is invalid/expired still 401s, same as
    get_current_user_via_header_or_query — only the top-level navigation
    ever supplies one at all, so a present-but-bad token can only mean
    someone's actual session expired (or was tampered with) on the one
    request that's supposed to carry the full per-learner assignment/
    lock check; silently downgrading THAT request to anonymous would let
    a stale or guessed link skip that check entirely, see
    get_scorm_content."""
    bearer = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None
    resolved = bearer or token
    if not resolved:
        return None
    return await _validate_token(resolved, db)


async def _validate_token(token: str, db: AsyncSession, allow_trial_suspended: bool = False) -> User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        jti = payload.get("jti")
        org_id = payload.get("org_id")
        token_role = payload.get("role")
        if user_id is None or jti is None or payload.get("type") != "access":
            raise credentials_error
    except JWTError:
        raise credentials_error

    # This is what makes the concurrent-session limit and logout actually
    # work: the JWT signature alone can't be revoked, but the session
    # record in Redis can be. If it's gone — evicted for going over the
    # session limit, or the user logged out — the token is rejected here
    # even though it hasn't technically expired yet.
    if not await is_session_active(user_id, jti):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or logged out elsewhere. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Schema-per-tenant (see the migration plan doc): point this session
    # at the right org's schema BEFORE querying User below — once an org
    # is migrated (schema_status READY), `users` only exists in its own
    # schema, not in `public` any more. org_id/role come straight off the
    # token's own claims (set at login time, see create_access_token) so
    # this needs no query beyond the one Org lookup already below, which
    # stays reachable regardless of search_path since `orgs` is a shared/
    # public table. Skipped for SUPER_ADMIN, same as every other
    # org-scoped check in this function — platform staff stay on
    # `public` and are never routed into one tenant's schema.
    #
    # Trade-off, accepted deliberately: this uses the token's org_id, not
    # a fresh DB lookup, so a user moved to a different org without
    # re-authenticating keeps resolving against their OLD org's schema
    # until they log in again and get a token with the new org_id. An
    # org reassignment is a rare, administrative action; the fix there is
    # to force that specific user's session(s) to re-login (revoke via
    # Redis, same mechanism the suspend/logout path already uses), not to
    # add a second, fresher org lookup to every single request.
    org_for_schema: Org | None = None
    if org_id and token_role != RoleName.SUPER_ADMIN.value:
        org_for_schema = (await db.execute(select(Org).where(Org.id == org_id))).scalar_one_or_none()
        if org_for_schema is not None:
            await tenancy.set_tenant_schema_for_org(db, org_for_schema)

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise credentials_error

    # Same idea as the org check below: a token issued before this user was
    # suspended/removed is still valid, so status is re-checked every request.
    if user.status in (UserStatus.SUSPENDED, UserStatus.DEACTIVATED):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is not active. Contact your administrator.",
        )

    # This is what actually cuts off a suspended org's users mid-session —
    # not just at login. A token issued before suspension is still
    # cryptographically valid and its Redis session is still active, so
    # without this check a suspended org's admin would keep working right
    # up until their access token naturally expired. Checked on every
    # request, same as the session-revocation check above. Platform staff
    # (SUPER_ADMIN) are parked in an internal org that customers never see
    # and is never suspended, but they're excluded here too, defensively.
    if user.role != RoleName.SUPER_ADMIN:
        # Reuse the Org row the schema-switch step above already fetched
        # when it's for this same org (the normal case) — only falls
        # back to a fresh query for the rare org-reassignment-without-
        # relogin edge case the comment above explains, where the
        # token's org_id and the freshly-loaded user's org_id disagree.
        if org_for_schema is not None and org_for_schema.id == user.org_id:
            org_obj = org_for_schema
        else:
            org_obj = (await db.execute(select(Org).where(Org.id == user.org_id))).scalar_one_or_none()
        if org_obj is not None:
            (
                org_status, trial_ends_at, suspension_reason, team_lead_caps, learner_caps,
            ) = (
                org_obj.status, org_obj.trial_ends_at, org_obj.suspension_reason,
                org_obj.team_lead_capabilities, org_obj.learner_capabilities,
            )
            # Transient (not a mapped column) — read via getattr(user,
            # "_team_lead_capabilities", None) by anything that computes
            # this user's effective capabilities later in the same
            # request (permission_service.user_capabilities's two
            # override params), so no second Org query is needed just
            # for that. Only ever set here, on the request's own
            # authenticated user — never assume it's present on a User
            # object fetched any other way (e.g. another user being
            # looked up/listed), and getattr(..., None) everywhere else
            # reflects that.
            user._team_lead_capabilities = team_lead_caps
            user._learner_capabilities = learner_caps

            # Lazy trial-expiry: no scheduler — the moment anyone touches
            # an org whose free trial ran out, flip it to SUSPENDED right
            # here, same spirit as the maintenance-mode check below. See
            # Org.trial_ends_at / suspension_reason's docstrings.
            if org_status == OrgStatus.TRIAL and trial_ends_at is not None and trial_ends_at < datetime.now(timezone.utc):
                org_obj.status = OrgStatus.SUSPENDED
                org_obj.suspension_reason = "trial_expired"
                await db.commit()
                org_status, suspension_reason = OrgStatus.SUSPENDED, "trial_expired"

            if org_status == OrgStatus.SUSPENDED and not (allow_trial_suspended and suspension_reason == "trial_expired"):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=(
                        "Your 15-day free trial has ended. Upgrade to a paid plan to keep using Riosmart LMS."
                        if suspension_reason == "trial_expired"
                        else "Your organization has been suspended. Contact your Riosmart representative."
                    ),
                )

    # Platform-wide maintenance mode (see PlatformSettings.maintenance_mode)
    # locks everyone except Super Admin out of every authenticated
    # endpoint — not just this one. Super Admin keeps working (and can
    # still log in) the whole time it's on. /auth/login itself doesn't go
    # through get_current_user, so a locked-out user can still obtain a
    # token; it's only once they try to USE it (e.g. /auth/me, right
    # after login) that this 503s and the frontend shows the maintenance
    # page instead.
    if user.role != RoleName.SUPER_ADMIN:
        settings_result = await db.execute(select(PlatformSettings.maintenance_mode).where(PlatformSettings.id == SINGLETON_ID))
        if settings_result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Riosmart LMS is currently undergoing maintenance. Please check back shortly.",
            )

    return user


async def get_current_user_and_jti(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> tuple[User, str]:
    """Same validation as get_current_user, but also hands back the
    session id — only /auth/logout needs this, to know which one
    Redis key to delete."""
    user = await get_current_user(token, db)
    payload = decode_token(token)
    return user, payload["jti"]


def require_role(*allowed_roles: RoleName):
    """
    Usage: @router.delete(..., dependencies=[Depends(require_role(RoleName.ORG_ADMIN))])

    This is the real enforcement point. The admin console hides buttons a
    Team Lead shouldn't see — this is what stops them calling the API
    directly and doing it anyway.

    Kept (rather than converted to require_capability everywhere) for the
    handful of gates that aren't really "capabilities" an org could hand
    to a custom role: SUPER_ADMIN-only platform endpoints (out of any
    org's reach), and learn.py's LEARNER-only gate (which deliberately
    EXCLUDES admins, the opposite of granting a capability). Everything
    an Org Admin can already delegate to a Team Lead or a custom role
    goes through require_capability below instead.
    """
    async def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles and user.role != RoleName.SUPER_ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role.value}' is not permitted to perform this action",
            )
        return user
    return checker


def require_capability(capability: str):
    """
    Usage: @router.delete(..., dependencies=[Depends(require_capability("courses.manage"))])

    The capability-aware sibling of require_role above — this is what
    makes a custom role (app.models.custom_role.CustomRole) actually do
    something. Super Admin and Org Admin always pass (see
    permission_service.has_capability); Team Lead and a custom role pass
    only if `capability` is in their own fixed/configured set; Learner
    never passes any capability check — UNLESS an Org Admin has
    overridden Team Lead's or Learner's capabilities for this org (see
    Org.team_lead_capabilities/learner_capabilities), which is read off
    the transient attributes _validate_token already stashed on `user`
    this same request, not a fresh query.
    """
    async def checker(user: User = Depends(get_current_user)) -> User:
        if not permission_service.has_capability(
            user, capability,
            team_lead_capabilities=getattr(user, "_team_lead_capabilities", None),
            learner_capabilities=getattr(user, "_learner_capabilities", None),
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"You don't have the '{capability}' permission",
            )
        return user
    return checker
