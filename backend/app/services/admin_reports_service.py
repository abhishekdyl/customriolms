"""The 4 new "All Reports" report types — Course Progress, Certificates
Given, Resources Used, Skill Gaps. "Combine Reports" (the page's 5th
tab) is deliberately NOT here — it just calls report_service.build_
reports directly, unchanged, since it's the exact same data the
standalone Analytics page already shows.

Same honesty rule as report_service.py/dashboard_service.py: every
number here comes from a real stored row, never estimated. Two gaps
the user explicitly accepted when scoping this (see the conversation
that decided it): Course Progress has no "Avg time" column (nothing in
this app tracks time-on-module yet) and no "Failed" status (only
Not started/In progress/Completed — there's no natural course-level
pass/fail source), and each per-module cell is Complete/Incomplete
rather than a true percentage (ModuleProgress only ever stores
completion + a quiz score, never a partial-progress %).

Team Lead scoping follows the same visible_team_ids rule as everywhere
else — course_service.list_enrolled already narrows to it internally,
so every report here that starts from list_enrolled's output inherits
that for free; team_id/group_id filters narrow FURTHER within that
(same precedence report_service.build_reports uses for its own
?team_id=).
"""
import uuid
from collections import defaultdict

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.certificate import Certificate
from app.models.course import Course
from app.models.module import ModuleType
from app.models.resource_download import ResourceDownload
from app.models.skill import Skill
from app.models.team_membership import TeamMembership
from app.models.user import RoleName, User
from app.schemas.admin_report import (
    CertificateGivenRowOut, CourseProgressModuleOut, CourseProgressReportOut, CourseProgressRowOut,
    ResourceUsedRowOut, SkillAchievementRowOut,
)
from app.services import course_service
from app.services import learn_service as progress_svc
from app.services.course_service import get_course_or_404, get_org_course_group_or_404


async def _team_member_ids(db: AsyncSession, team_id: uuid.UUID) -> set[uuid.UUID]:
    rows = await db.execute(select(TeamMembership.user_id).where(TeamMembership.team_id == team_id))
    return {r[0] for r in rows.all()}


async def _scope_enrolled(db, viewer: User, course: Course, team_id, group_id):
    """list_enrolled already narrows to viewer's own visible_team_ids; this
    narrows FURTHER to one specific team or one specific course group,
    same "pick one within what you can already see" precedence
    report_service.build_reports uses for its own ?team_id=."""
    enrolled = await course_service.list_enrolled(db, course, viewer)
    if team_id is not None:
        member_ids = await _team_member_ids(db, team_id)
        enrolled = [r for r in enrolled if r.user_id in member_ids]
    if group_id is not None:
        group = await get_org_course_group_or_404(db, viewer.org_id, group_id)
        member_ids = set(group.member_user_ids or [])
        enrolled = [r for r in enrolled if r.user_id in member_ids]
    return enrolled


async def course_progress_report(
    db: AsyncSession, viewer: User, course_id: uuid.UUID,
    team_id: uuid.UUID | None = None, group_id: uuid.UUID | None = None,
) -> CourseProgressReportOut:
    course = await get_course_or_404(db, course_id, viewer.org_id)
    modules = sorted(course.modules, key=lambda m: m.position)
    enrolled = await _scope_enrolled(db, viewer, course, team_id, group_id)

    rows: list[CourseProgressRowOut] = []
    for learner in enrolled:
        done = await progress_svc.completed_map(db, learner.user_id)
        pct, _, _ = progress_svc.course_progress(course, done)
        status = "completed" if pct >= 100 else ("not_started" if pct == 0 else "in_progress")
        scores = [done[m.id].score for m in modules if m.id in done and done[m.id].score is not None]
        rows.append(CourseProgressRowOut(
            user_id=learner.user_id, name=learner.name, email=learner.email, status=status,
            module_complete={str(m.id): m.id in done for m in modules},
            avg_score=round(sum(scores) / len(scores)) if scores else None,
        ))
    rows.sort(key=lambda r: r.name.lower())
    return CourseProgressReportOut(
        course_id=course.id, course_title=course.title,
        modules=[CourseProgressModuleOut(id=m.id, title=m.title) for m in modules],
        rows=rows,
    )


async def certificates_given_report(
    db: AsyncSession, viewer: User, user_id: uuid.UUID | None = None,
) -> list[CertificateGivenRowOut]:
    from app.services.permission_service import visible_team_ids
    team_ids = visible_team_ids(viewer)
    q = (
        select(Certificate, User)
        .join(User, User.id == Certificate.user_id)
        .where(User.org_id == viewer.org_id, User.role == RoleName.LEARNER)
    )
    if team_ids is not None:
        q = q.where(User.id.in_(select(TeamMembership.user_id).where(TeamMembership.team_id.in_(team_ids))))
    if user_id is not None:
        q = q.where(Certificate.user_id == user_id)
    rows = (await db.execute(q.order_by(Certificate.issued_at.desc()))).all()

    # Certificate.course_id is a plain UUID, not a real FK (see that
    # model's own docstring on why) — batch-resolve titles once rather
    # than a relationship/join.
    course_titles = dict((await db.execute(select(Course.id, Course.title).where(Course.org_id == viewer.org_id))).all())

    return [
        CertificateGivenRowOut(
            user_id=user.id, name=user.full_name, email=user.email,
            course_id=cert.course_id, course_title=course_titles.get(cert.course_id, "—"),
            issued_at=cert.issued_at, code=cert.code,
        )
        for cert, user in rows
    ]


_RESOURCE_MODULE_TYPES = (ModuleType.WATCH, ModuleType.READ, ModuleType.SCORM)


async def resources_used_report(
    db: AsyncSession, viewer: User, course_id: uuid.UUID | None = None,
) -> list[ResourceUsedRowOut]:
    courses_q = select(Course).where(Course.org_id == viewer.org_id)
    if course_id is not None:
        courses_q = courses_q.where(Course.id == course_id)
    courses = list((await db.execute(courses_q)).scalars().all())

    out: list[ResourceUsedRowOut] = []
    for course in courses:
        resource_modules = [m for m in course.modules if m.type in _RESOURCE_MODULE_TYPES]
        if not resource_modules:
            continue
        enrolled_ids = {r.user_id for r in await course_service.list_enrolled(db, course, viewer)}
        module_ids = [m.id for m in resource_modules]
        dl_rows = await db.execute(
            select(ResourceDownload.module_id, ResourceDownload.user_id, func.max(ResourceDownload.downloaded_at))
            .where(ResourceDownload.module_id.in_(module_ids))
            .group_by(ResourceDownload.module_id, ResourceDownload.user_id)
        )
        by_module: dict[uuid.UUID, dict[uuid.UUID, object]] = defaultdict(dict)
        for module_id, user_id, last_at in dl_rows.all():
            if user_id in enrolled_ids:  # a learner who downloaded before being un-enrolled shouldn't still count
                by_module[module_id][user_id] = last_at

        for m in resource_modules:
            downloaders = by_module.get(m.id, {})
            out.append(ResourceUsedRowOut(
                course_id=course.id, course_title=course.title, module_id=m.id, resource_name=m.title,
                enrolled_count=len(enrolled_ids), downloaded_count=len(downloaders),
                download_pct=round(100 * len(downloaders) / len(enrolled_ids)) if enrolled_ids else None,
                last_downloaded_at=max(downloaders.values()) if downloaders else None,
            ))
    out.sort(key=lambda r: (r.course_title.lower(), r.resource_name.lower()))
    return out


async def skill_achievement_report(
    db: AsyncSession, viewer: User, course_id: uuid.UUID | None = None,
    team_id: uuid.UUID | None = None, group_id: uuid.UUID | None = None,
) -> list[SkillAchievementRowOut]:
    """A module "assigns" its own tagged skills to a learner the moment
    they complete it WITH a passing grade — for a QUIZ module that means
    score >= threshold; every other module type has no score at all
    (ModuleProgress.score is null for non-quiz modules), so plain
    completion counts as passing, same convention complete_module
    already uses elsewhere. Matches the user's own rule verbatim:
    "module complete honga chahiye passing grade se tabhi skill assign
    honge" — see the conversation that decided this."""
    skill_names = dict((await db.execute(select(Skill.id, Skill.name).where(Skill.org_id == viewer.org_id))).all())

    courses_q = select(Course).where(Course.org_id == viewer.org_id)
    if course_id is not None:
        courses_q = courses_q.where(Course.id == course_id)
    courses = list((await db.execute(courses_q)).scalars().all())

    out: list[SkillAchievementRowOut] = []
    for course in courses:
        skill_modules = [m for m in course.modules if m.skill_ids]
        if not skill_modules:
            continue
        enrolled = await _scope_enrolled(db, viewer, course, team_id, group_id)
        for learner in enrolled:
            done = await progress_svc.completed_map(db, learner.user_id)
            achieved: set[uuid.UUID] = set()
            for m in skill_modules:
                mp = done.get(m.id)
                if mp is None:
                    continue
                passed = mp.score is None or mp.score >= m.threshold
                if passed:
                    achieved.update(m.skill_ids or [])
            out.append(SkillAchievementRowOut(
                course_id=course.id, course_title=course.title,
                user_id=learner.user_id, name=learner.name, email=learner.email,
                skill_names=sorted(skill_names.get(sid, "—") for sid in achieved),
            ))
    out.sort(key=lambda r: (r.course_title.lower(), r.name.lower()))
    return out
