import secrets
import uuid
from datetime import datetime, timezone

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.referral_award import ReferralAward
from app.models.user import User

CODE_LENGTH = 8  # e.g. "A1B2C3D4" — short enough to read out loud/type by hand


async def get_or_create_referral_code(db: AsyncSession, user: User) -> str:
    """Lazily generates this user's own referral code the first time
    anything asks for it (the "Refer & earn" card, GET /learn/referral)
    rather than at every account-creation call site — see User.referral_code's
    docstring for why. Idempotent: returns the existing code on every
    call after the first."""
    if user.referral_code:
        return user.referral_code
    while True:
        candidate = secrets.token_hex(CODE_LENGTH // 2).upper()
        exists = (await db.execute(select(User.id).where(User.referral_code == candidate))).scalar_one_or_none()
        if not exists:
            break
    user.referral_code = candidate
    await db.commit()
    await db.refresh(user)
    return user.referral_code


async def find_referrer(db: AsyncSession, org_id: uuid.UUID, code: str) -> User | None:
    """Resolves a typed referral code to the User who owns it, scoped to
    one org — a code only means something within the org it was
    generated in, same as org_slug. Case-insensitive since
    generate_referral_code always uppercases, but a visitor might not."""
    code = code.strip().upper()
    if not code:
        return None
    result = await db.execute(select(User).where(User.org_id == org_id, User.referral_code == code))
    return result.scalar_one_or_none()


async def award_referral(db: AsyncSession, user: User) -> None:
    """Called once, from users.update_user_status, exactly when flipping
    this user from INVITED to ACTIVE — see ReferralAward's own docstring
    for why approval-time rather than signup-time. A no-op for anyone
    without a referrer (most users), and for a referrer whose org has
    referral_points set to 0 (the "referral is validated/counted but not
    rewarded" case — see referral_stats_for below, which still counts
    these for the referrer's "X people joined" tally even at 0 points).
    Safe to call more than once for the same user: the unique constraint
    on ReferralAward.referred_user_id means a second call is a no-op
    (caught and ignored) rather than a double payout."""
    if not user.referred_by_user_id:
        return
    existing = (
        await db.execute(select(ReferralAward.id).where(ReferralAward.referred_user_id == user.id))
    ).scalar_one_or_none()
    if existing:
        return
    from app.models.org import Org  # local import — avoids a module-level cycle with org.py importing user-adjacent modules

    org = (await db.execute(select(Org).where(Org.id == user.org_id))).scalar_one()
    db.add(ReferralAward(
        org_id=user.org_id,
        referrer_user_id=user.referred_by_user_id,
        referred_user_id=user.id,
        points=org.referral_points,
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()


async def referral_stats_for(db: AsyncSession, user_id: uuid.UUID) -> tuple[int, int]:
    """(referral_count, points_earned) — this user's own referral
    program stats, for the "Refer & earn" card. Counts every awarded
    referral regardless of its points value (a 0-point award still
    counts as "N people joined using your code", even while the org's
    referral_points setting is currently 0 or was 0 at the time)."""
    row = (
        await db.execute(
            select(func.count(ReferralAward.id), func.coalesce(func.sum(ReferralAward.points), 0))
            .where(ReferralAward.referrer_user_id == user_id)
        )
    ).one()
    return int(row[0]), int(row[1])


async def referral_points_by_user(db: AsyncSession, org_id: uuid.UUID) -> dict[uuid.UUID, int]:
    """Summed straight into learn_service.points_by_user — see that
    function's own docstring, now also naming referral points as a
    leaderboard source."""
    rows = await db.execute(
        select(ReferralAward.referrer_user_id, func.sum(ReferralAward.points))
        .where(ReferralAward.org_id == org_id)
        .group_by(ReferralAward.referrer_user_id)
    )
    return {uid: int(total) for uid, total in rows.all()}
