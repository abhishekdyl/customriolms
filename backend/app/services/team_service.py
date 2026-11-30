"""Keeps User.team_id (a single "primary team") and the real,
many-to-many TeamMembership table in sync as one unit — see
TeamMembership's own docstring for why both exist. Every place that
adds/removes a user to/from a team should go through these helpers
rather than touching either one directly, so the two never drift apart.
"""
import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.team_membership import TeamMembership
from app.models.user import User


async def set_primary_team(db: AsyncSession, user: User, team_id: uuid.UUID | None) -> None:
    """Replaces ALL of this user's team memberships with just `team_id`
    (or none, if null) — for the single-team-assuming callers that don't
    know about or care about multi-team membership: invite, bulk CSV,
    the admin profile-edit form, and the original single
    PATCH /users/{id}/team / bulk-team endpoints. A user moved to "Team
    B" this way leaves every other team they were in, same as before
    this table existed."""
    await db.execute(delete(TeamMembership).where(TeamMembership.user_id == user.id))
    if team_id is not None:
        db.add(TeamMembership(user_id=user.id, team_id=team_id))
    user.team_id = team_id


async def add_team_membership(db: AsyncSession, user: User, team_id: uuid.UUID) -> None:
    """Adds this team as an ADDITIONAL membership — the rest of the
    user's teams are untouched. Idempotent. Sets team_id (the "primary"
    display team) only if the user had none yet, so a user's first team
    is always their primary one, same as before multi-team existed."""
    existing = await db.execute(
        select(TeamMembership).where(TeamMembership.user_id == user.id, TeamMembership.team_id == team_id)
    )
    if existing.scalar_one_or_none() is None:
        db.add(TeamMembership(user_id=user.id, team_id=team_id))
    if user.team_id is None:
        user.team_id = team_id


async def remove_team_membership(db: AsyncSession, user: User, team_id: uuid.UUID) -> None:
    """Removes just this one membership, leaving every other team the
    user is in untouched. If this happened to be their primary
    (display) team, the primary moves to their oldest remaining
    membership, or to no team at all if this was their last one."""
    await db.execute(
        delete(TeamMembership).where(TeamMembership.user_id == user.id, TeamMembership.team_id == team_id)
    )
    if user.team_id == team_id:
        remaining = await db.execute(
            select(TeamMembership.team_id)
            .where(TeamMembership.user_id == user.id)
            .order_by(TeamMembership.created_at)
            .limit(1)
        )
        user.team_id = remaining.scalar_one_or_none()
