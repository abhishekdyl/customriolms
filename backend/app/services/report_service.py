"""Org-wide Reports & Analytics — the "how's the org actually doing"
view, one level above a single course's own Grades tab or a single
learner's own dashboard.

Same honesty rule as dashboard_service.py (see its module docstring):
every number here comes from a real stored row or a real computed
average over stored rows. No due-date/overdue concept, no historical
snapshot table — so this reports day-by-day *activity* (modules
completed, quiz attempts, certificates issued — all of which have a
real timestamp) rather than a fabricated "course completions over
time" line, since a course-level completion event itself isn't stored
for every course (only certificate-enabled ones get a timestamped
record, via Certificate.issued_at).

Team Lead scoping is the same rule used everywhere else in courses.py/
course_service.py: a Team Lead only ever sees their own team(s)' —
every team they manage, by default every team in the org — never
data outside that. list_enrolled/list_gradebook already implement
that per-course scoping, so course performance rows are built by
calling straight into them rather than re-deriving who's "in scope" a
second, possibly-inconsistent way.

Every function here takes an explicit, already-resolved `team_ids`
(None = no restriction, a list = exactly these teams) rather than
re-deriving it from `viewer` itself — build_reports resolves it once,
via permission_service.visible_team_ids, optionally narrowed further
to a single ?team_id= the caller asked for (see build_reports), so a
Team Lead managing several teams can pull one team's own report
without the whole file threading a raw query-param through.
"""
import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.certificate import Certificate
from app.models.course import Course
from app.models.module_progress import ModuleProgress
from app.models.quiz_attempt import QuizAttempt
from app.models.team import Team
from app.models.team_membership import TeamMembership
from app.models.user import RoleName, User, UserStatus
from app.schemas.report import ActivityPointOut, CoursePerformanceOut, ReportOverviewOut, ReportsOut
from app.services import course_service
from app.services import learn_service as progress_svc
from app.services.permission_service import visible_team_ids


def _learner_scope(query, viewer: User, team_ids: list[uuid.UUID] | None):
    """Every org-wide query here starts from the org; team_ids (already
    resolved by build_reports) then narrows it when not None."""
    query = query.where(User.org_id == viewer.org_id, User.role == RoleName.LEARNER)
    if team_ids is not None:
        query = query.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
    return query


async def _scoped_learners(db: AsyncSession, viewer: User, team_ids: list[uuid.UUID] | None) -> list[User]:
    rows = await db.execute(
        _learner_scope(select(User), viewer, team_ids).where(User.status.in_([UserStatus.ACTIVE, UserStatus.INVITED]))
    )
    return list(rows.scalars().all())


async def _overview(db: AsyncSession, viewer: User, courses: list[Course], team_ids: list[uuid.UUID] | None) -> ReportOverviewOut:
    learners = await _scoped_learners(db, viewer, team_ids)
    total_courses = sum(1 for c in courses if c.published)

    pcts: list[int] = []
    for learner in learners:
        assigned = [
            c for c in courses
            if learner.id in (c.assigned_user_ids or [])
            or (learner.team_id is not None and learner.team_id in (c.assigned_team_ids or []))
        ]
        if not assigned:
            continue
        done = await progress_svc.completed_map(db, learner.id)
        pcts.extend(progress_svc.course_progress(c, done)[0] for c in assigned)

    avg_completion = round(sum(pcts) / len(pcts)) if pcts else 0
    not_started_pct = round(100 * sum(1 for p in pcts if p == 0) / len(pcts)) if pcts else 0

    cert_q = select(func.count(Certificate.id)).select_from(Certificate).join(User, User.id == Certificate.user_id).where(
        User.org_id == viewer.org_id, User.role == RoleName.LEARNER,
    )
    quiz_q = select(func.count(QuizAttempt.id)).select_from(QuizAttempt).join(User, User.id == QuizAttempt.user_id).where(
        User.org_id == viewer.org_id, User.role == RoleName.LEARNER,
    )
    quiz_pass_q = select(func.count(QuizAttempt.id)).select_from(QuizAttempt).join(User, User.id == QuizAttempt.user_id).where(
        User.org_id == viewer.org_id, User.role == RoleName.LEARNER, QuizAttempt.passed == True,  # noqa: E712
    )
    if team_ids is not None:
        cert_q = cert_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
        quiz_q = quiz_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
        quiz_pass_q = quiz_pass_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))

    certificates_issued = (await db.execute(cert_q)).scalar() or 0
    quiz_attempts_total = (await db.execute(quiz_q)).scalar() or 0
    quiz_passed = (await db.execute(quiz_pass_q)).scalar() or 0
    quiz_pass_rate = round(100 * quiz_passed / quiz_attempts_total) if quiz_attempts_total else None

    return ReportOverviewOut(
        total_learners=len(learners), total_courses=total_courses,
        avg_completion_pct=avg_completion, not_started_pct=not_started_pct,
        certificates_issued=certificates_issued, quiz_attempts_total=quiz_attempts_total,
        quiz_pass_rate=quiz_pass_rate,
    )


async def _course_rows(
    db: AsyncSession, viewer: User, courses: list[Course], team_ids: list[uuid.UUID] | None,
) -> list[CoursePerformanceOut]:
    # One batched query for certs-per-course beats N — there can be dozens
    # of courses in an org's catalogue.
    course_ids = [c.id for c in courses]
    cert_rows = await db.execute(
        select(Certificate.course_id, func.count(Certificate.id)).select_from(Certificate)
        .join(User, User.id == Certificate.user_id)
        .where(Certificate.course_id.in_(course_ids), User.org_id == viewer.org_id)
        .group_by(Certificate.course_id)
    )
    certs_by_course: dict[uuid.UUID, int] = {cid: n for cid, n in cert_rows.all()}

    # course_service.list_enrolled/list_gradebook already narrow to every
    # team `viewer` can see (visible_team_ids(viewer) — could be several,
    # by default every team in the org); team_ids here is this *report
    # call's* own scope, which can be narrower still (a single
    # ?team_id= pick within what the viewer manages) — so filter once
    # more to exactly that, by membership rather than team_name (not a
    # stable key across two same-named teams).
    member_ids: set[uuid.UUID] | None = None
    if team_ids is not None:
        rows = await db.execute(select(User.id).where(User.org_id == viewer.org_id, User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids)))))
        member_ids = {r[0] for r in rows.all()}

    out: list[CoursePerformanceOut] = []
    for course in courses:
        enrolled = await course_service.list_enrolled(db, course, viewer)
        if member_ids is not None:
            enrolled = [r for r in enrolled if r.user_id in member_ids]
        if team_ids is not None and not enrolled:
            continue  # nothing in scope is on this course — skip the empty row
        completed = sum(1 for r in enrolled if r.completed)
        gradebook = await course_service.list_gradebook(db, course, viewer)
        gradebook_learners = gradebook.learners if member_ids is None else [
            r for r in gradebook.learners if r.user_id in member_ids
        ]
        graded = [r for r in gradebook_learners if r.weighted_grade is not None]
        avg_grade = round(sum(r.weighted_grade for r in graded) / len(graded)) if graded else None
        pass_rate = round(100 * sum(1 for r in graded if r.passed) / len(graded)) if graded else None

        out.append(CoursePerformanceOut(
            course_id=str(course.id), title=course.title, published=course.published,
            enrolled_count=len(enrolled), completed_count=completed,
            completion_pct=round(100 * completed / len(enrolled)) if enrolled else None,
            avg_grade=avg_grade, pass_rate=pass_rate,
            certificates_issued=certs_by_course.get(course.id, 0),
        ))
    out.sort(key=lambda r: (-r.enrolled_count, r.title.lower()))
    return out


async def _trend(db: AsyncSession, viewer: User, days: int, team_ids: list[uuid.UUID] | None) -> list[ActivityPointOut]:
    since = datetime.now(timezone.utc) - timedelta(days=days - 1)
    # Certificate.issued_at is stored naive (see Certificate's own
    # docstring — asyncpg rejects an aware value against that column),
    # unlike ModuleProgress/QuizAttempt's timezone-aware columns.
    since_naive = since.replace(tzinfo=None)

    mp_q = select(func.date(ModuleProgress.completed_at), func.count(ModuleProgress.id)).select_from(ModuleProgress).join(
        User, User.id == ModuleProgress.user_id
    ).where(User.org_id == viewer.org_id, User.role == RoleName.LEARNER, ModuleProgress.completed_at >= since)
    qa_q = select(func.date(QuizAttempt.created_at), func.count(QuizAttempt.id)).select_from(QuizAttempt).join(
        User, User.id == QuizAttempt.user_id
    ).where(User.org_id == viewer.org_id, User.role == RoleName.LEARNER, QuizAttempt.created_at >= since)
    cert_q = select(func.date(Certificate.issued_at), func.count(Certificate.id)).select_from(Certificate).join(
        User, User.id == Certificate.user_id
    ).where(User.org_id == viewer.org_id, User.role == RoleName.LEARNER, Certificate.issued_at >= since_naive)
    if team_ids is not None:
        mp_q = mp_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
        qa_q = qa_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
        cert_q = cert_q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))

    mp_rows = dict((await db.execute(mp_q.group_by(func.date(ModuleProgress.completed_at)))).all())
    qa_rows = dict((await db.execute(qa_q.group_by(func.date(QuizAttempt.created_at)))).all())
    cert_rows = dict((await db.execute(cert_q.group_by(func.date(Certificate.issued_at)))).all())

    today = datetime.now(timezone.utc).date()
    points: list[ActivityPointOut] = []
    for i in range(days):
        d = today - timedelta(days=days - 1 - i)
        points.append(ActivityPointOut(
            date=d,
            modules_completed=mp_rows.get(d, 0),
            quiz_attempts=qa_rows.get(d, 0),
            certificates_issued=cert_rows.get(d, 0),
        ))
    return points


async def build_reports(
    db: AsyncSession, viewer: User, days: int = 14, team_id: uuid.UUID | None = None,
) -> ReportsOut:
    """team_id (optional) asks for ONE specific team's own report —
    e.g. a Team Lead managing several teams viewing just one of them —
    rather than the aggregate across everything `viewer` can see. It
    must be one of viewer's own visible_team_ids (an Org Admin, whose
    visible_team_ids is always None, may pick any team in the org;
    anyone else can only narrow within what they already see — never
    broaden it)."""
    team_ids = visible_team_ids(viewer)
    if team_id is not None:
        if team_ids is not None and team_id not in team_ids:
            raise HTTPException(status_code=403, detail="You don't have access to that team's report")
        team_check = await db.execute(select(Team.id).where(Team.id == team_id, Team.org_id == viewer.org_id))
        if team_check.scalar_one_or_none() is None:
            raise HTTPException(status_code=404, detail="Team not found")
        team_ids = [team_id]

    courses = list((await db.execute(select(Course).where(Course.org_id == viewer.org_id))).scalars().all())
    overview = await _overview(db, viewer, courses, team_ids)
    course_rows = await _course_rows(db, viewer, courses, team_ids)
    trend = await _trend(db, viewer, days, team_ids)
    return ReportsOut(overview=overview, courses=course_rows, trend=trend)
