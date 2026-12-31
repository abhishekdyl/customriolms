import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assessment_assignment import AssessmentAssignment, AssessmentAssignmentTarget, AssignmentStatus, AssignmentTargetType
from app.models.course import Course
from app.models.course_group import CourseGroup
from app.models.team import Team
from app.models.team_membership import TeamMembership
from app.models.user import User, UserStatus
from app.schemas.assessment_assignment import AssessmentAssignmentIn


async def _validate_targets(db: AsyncSession, org_id: uuid.UUID, targets: list) -> None:
    """Confirms every non-ALL_USERS target_id actually exists in this
    org before the assignment is saved — same "fail fast, don't save a
    dangling reference" reasoning as Course.assign's own team/user id
    checks."""
    team_ids = {t.target_id for t in targets if t.target_type == AssignmentTargetType.TEAM}
    group_ids = {t.target_id for t in targets if t.target_type == AssignmentTargetType.GROUP}
    course_ids = {t.target_id for t in targets if t.target_type == AssignmentTargetType.COURSE}
    user_ids = {t.target_id for t in targets if t.target_type == AssignmentTargetType.USER}

    if team_ids:
        found = (await db.execute(select(Team.id).where(Team.id.in_(team_ids), Team.org_id == org_id))).scalars().all()
        if missing := team_ids - set(found):
            raise HTTPException(status_code=404, detail=f"Team(s) not found: {missing}")
    if group_ids:
        found = (await db.execute(select(CourseGroup.id).where(CourseGroup.id.in_(group_ids), CourseGroup.org_id == org_id))).scalars().all()
        if missing := group_ids - set(found):
            raise HTTPException(status_code=404, detail=f"Group(s) not found: {missing}")
    if course_ids:
        found = (await db.execute(select(Course.id).where(Course.id.in_(course_ids), Course.org_id == org_id))).scalars().all()
        if missing := course_ids - set(found):
            raise HTTPException(status_code=404, detail=f"Course(s) not found: {missing}")
    if user_ids:
        found = (await db.execute(select(User.id).where(User.id.in_(user_ids), User.org_id == org_id))).scalars().all()
        if missing := user_ids - set(found):
            raise HTTPException(status_code=404, detail=f"User(s) not found: {missing}")


async def list_assignments(db: AsyncSession, org_id: uuid.UUID, assessment_id: uuid.UUID) -> list[AssessmentAssignment]:
    result = await db.execute(
        select(AssessmentAssignment)
        .where(AssessmentAssignment.assessment_id == assessment_id, AssessmentAssignment.org_id == org_id)
        .order_by(AssessmentAssignment.created_at.desc())
    )
    return list(result.scalars().all())


async def get_assignment_or_404(db: AsyncSession, assignment_id: uuid.UUID, org_id: uuid.UUID) -> AssessmentAssignment:
    result = await db.execute(
        select(AssessmentAssignment).where(AssessmentAssignment.id == assignment_id, AssessmentAssignment.org_id == org_id)
    )
    assignment = result.scalar_one_or_none()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return assignment


async def create_assignment(
    db: AsyncSession, org_id: uuid.UUID, assessment_id: uuid.UUID, created_by: uuid.UUID, body: AssessmentAssignmentIn,
) -> AssessmentAssignment:
    await _validate_targets(db, org_id, body.targets)
    assignment = AssessmentAssignment(
        org_id=org_id, assessment_id=assessment_id, created_by=created_by,
        start_at=body.start_at, due_at=body.due_at, end_at=body.end_at,
        late_submission_allowed=body.late_submission_allowed, max_attempts_override=body.max_attempts_override,
        targets=[AssessmentAssignmentTarget(target_type=t.target_type, target_id=t.target_id) for t in body.targets],
    )
    db.add(assignment)
    await db.commit()
    await db.refresh(assignment, attribute_names=["targets"])
    return assignment


async def update_assignment(db: AsyncSession, org_id: uuid.UUID, assignment: AssessmentAssignment, body: AssessmentAssignmentIn) -> AssessmentAssignment:
    await _validate_targets(db, org_id, body.targets)
    assignment.start_at = body.start_at
    assignment.due_at = body.due_at
    assignment.end_at = body.end_at
    assignment.late_submission_allowed = body.late_submission_allowed
    assignment.max_attempts_override = body.max_attempts_override

    for t in list(assignment.targets):
        await db.delete(t)
    for t in body.targets:
        db.add(AssessmentAssignmentTarget(assignment_id=assignment.id, target_type=t.target_type, target_id=t.target_id))

    await db.commit()
    await db.refresh(assignment, attribute_names=["targets"])
    return assignment


async def publish_assignment(db: AsyncSession, assignment: AssessmentAssignment) -> AssessmentAssignment:
    assignment.status = AssignmentStatus.PUBLISHED
    await db.commit()
    await db.refresh(assignment)
    return assignment


async def delete_assignment(db: AsyncSession, assignment: AssessmentAssignment) -> None:
    await db.delete(assignment)  # cascades to its targets
    await db.commit()


def availability_state(assignment: AssessmentAssignment) -> str:
    """Derived label — see AssessmentAssignment's own docstring on why
    this isn't a 3rd/4th stored status value."""
    if assignment.status == AssignmentStatus.DRAFT:
        return "draft"
    now = datetime.now(timezone.utc)
    if assignment.end_at and now > assignment.end_at:
        return "closed"
    if assignment.start_at and now < assignment.start_at:
        return "scheduled"
    return "active"


async def resolve_eligible_user_ids(db: AsyncSession, org_id: uuid.UUID, assignment: AssessmentAssignment) -> set[uuid.UUID]:
    """Unions every target's own members, deduping for free (the doc's
    own rule 5 — same user via 2 targets still counts once). ALL_USERS
    means every ACTIVE user in the org specifically (the doc's own
    wording: "Sabhi eligible active users"); the other target types
    return whoever is actually in them regardless of status — a
    suspended/deactivated learner losing access entirely is enforced at
    attempt-time (Phase 3), the same place every other suspended-user
    check in this codebase lives, not duplicated here."""
    eligible: set[uuid.UUID] = set()

    for target in assignment.targets:
        if target.target_type == AssignmentTargetType.ALL_USERS:
            active = (await db.execute(select(User.id).where(User.org_id == org_id, User.status == UserStatus.ACTIVE))).scalars().all()
            return set(active)  # short-circuit — nothing else can add more than "everyone"

        if target.target_type == AssignmentTargetType.TEAM:
            members = (await db.execute(select(TeamMembership.user_id).where(TeamMembership.team_id == target.target_id))).scalars().all()
            eligible.update(members)

        elif target.target_type == AssignmentTargetType.GROUP:
            group = (await db.execute(select(CourseGroup).where(CourseGroup.id == target.target_id, CourseGroup.org_id == org_id))).scalar_one_or_none()
            if group:
                eligible.update(group.member_user_ids or [])

        elif target.target_type == AssignmentTargetType.COURSE:
            course = (await db.execute(select(Course).where(Course.id == target.target_id, Course.org_id == org_id))).scalar_one_or_none()
            if course:
                eligible.update(course.assigned_user_ids or [])
                if course.assigned_team_ids:
                    members = (await db.execute(
                        select(TeamMembership.user_id).where(TeamMembership.team_id.in_(course.assigned_team_ids))
                    )).scalars().all()
                    eligible.update(members)

        elif target.target_type == AssignmentTargetType.USER:
            eligible.add(target.target_id)

    return eligible


async def list_eligible_assignments_for_user(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> list[AssessmentAssignment]:
    """Backs Phase 5's 'My Assessments'/course-embedded listing — the
    one thing Phase 2/3 never needed: a learner doesn't know an
    assignment's id up front (admin-side screens always start from one
    specific assessment/assignment they're already looking at), so
    there was no "which assignments am I even eligible for" query
    before this. Scans every PUBLISHED assignment in the org and keeps
    the ones resolve_eligible_user_ids actually includes this user in —
    fine at this feature's expected scale (same org-wide scan shape as
    the admin assignment-list screen's own per-row eligible_user_count
    computation); a dedicated eligibility index isn't worth building
    until a real org shows this is slow."""
    result = await db.execute(
        select(AssessmentAssignment).where(AssessmentAssignment.org_id == org_id, AssessmentAssignment.status == AssignmentStatus.PUBLISHED)
    )
    assignments = result.scalars().all()
    eligible_assignments = []
    for assignment in assignments:
        eligible_ids = await resolve_eligible_user_ids(db, org_id, assignment)
        if user_id in eligible_ids:
            eligible_assignments.append(assignment)
    return eligible_assignments
