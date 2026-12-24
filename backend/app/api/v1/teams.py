import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.team import Team
from app.models.team_membership import TeamMembership
from app.models.user import User
from app.schemas.team import TeamCreate, TeamOut, TeamSkillCoverage, TeamUpdate
from app.services import dashboard_service
from app.services.permission_service import visible_team_ids

router = APIRouter(prefix="/api/v1/teams", tags=["teams"])


@router.get(
    "/skill-coverage", response_model=list[TeamSkillCoverage],
    dependencies=[Depends(require_capability("teams.manage"))],
)
async def get_skill_coverage(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Average %-built per skill, per team — backs the Org Admin dashboard's
    skill-coverage heatmap. Declared before "/{team_id}" routes so FastAPI
    doesn't try to parse "skill-coverage" as a team id."""
    coverage = await dashboard_service.team_skill_coverage(db, current_user.org_id)
    return [TeamSkillCoverage(team_id=tid, scores=scores) for tid, scores in coverage.items()]


@router.get("", response_model=list[TeamOut], dependencies=[Depends(require_capability("teams.view"))])
async def list_teams(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """
    Every list endpoint filters by org_id from the authenticated user's
    token — never from a query param the client could tamper with.

    A Team Lead sees every team in the org by default (visible_team_ids
    is None) — same as an Org Admin — unless their Org Admin has
    narrowed them to a specific subset via managed_team_ids.
    """
    team_ids = visible_team_ids(current_user)
    # Counts every real membership (TeamMembership), not just whoever's
    # *primary* team (User.team_id) this is — a user in 2 teams counts
    # toward both.
    query = (
        select(Team, func.count(func.distinct(TeamMembership.user_id)).label("member_count"))
        .outerjoin(TeamMembership, TeamMembership.team_id == Team.id)
        .where(Team.org_id == current_user.org_id)
    )
    if team_ids is not None:
        query = query.where(Team.id.in_(team_ids))
    result = await db.execute(query.group_by(Team.id))
    return [TeamOut(id=t.id, name=t.name, description=t.description, member_count=count) for t, count in result.all()]


@router.post("", response_model=TeamOut, dependencies=[Depends(require_capability("teams.manage"))])
async def create_team(body: TeamCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    team = Team(org_id=current_user.org_id, name=body.name, description=body.description)
    db.add(team)
    await db.commit()
    await db.refresh(team)
    return TeamOut(id=team.id, name=team.name, description=team.description, member_count=0)


@router.patch("/{team_id}", response_model=TeamOut, dependencies=[Depends(require_capability("teams.manage"))])
async def rename_team(team_id: uuid.UUID, body: TeamUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    team = await _get_team_or_404(db, team_id, current_user.org_id)
    team.name = body.name
    team.description = body.description
    await db.commit()
    return TeamOut(id=team.id, name=team.name, description=team.description)


@router.delete("/{team_id}", status_code=204, dependencies=[Depends(require_capability("teams.manage"))])
async def delete_team(team_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    team = await _get_team_or_404(db, team_id, current_user.org_id)
    # Members are NOT cascade-deleted — they become unassigned, matching
    # the "Uncategorized" pattern used for course categories. A team
    # disappearing should never silently delete people's accounts.
    # TeamMembership rows for this team cascade-delete at the DB level
    # (ondelete="CASCADE"); anyone whose *primary* team (User.team_id)
    # was this one needs it recomputed afterward — to another team they
    # were already in, or to none if this was their last one.
    affected = await db.execute(select(User).where(User.team_id == team_id))
    affected_users = list(affected.scalars().all())
    await db.delete(team)
    await db.flush()
    for user in affected_users:
        remaining = await db.execute(
            select(TeamMembership.team_id)
            .where(TeamMembership.user_id == user.id)
            .order_by(TeamMembership.created_at)
            .limit(1)
        )
        user.team_id = remaining.scalar_one_or_none()
    await db.commit()


async def _get_team_or_404(db: AsyncSession, team_id: uuid.UUID, org_id: uuid.UUID) -> Team:
    result = await db.execute(select(Team).where(Team.id == team_id, Team.org_id == org_id))
    team = result.scalar_one_or_none()
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return team
