import csv
import io
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attempt_override import ModuleAttemptOverride
from app.models.badge import Badge
from app.models.category import Category
from app.models.course import Course
from app.models.course_due_override import CourseDueOverride
from app.models.course_enrolment_payment import CourseEnrolmentPayment, CourseEnrolmentPaymentStatus
from app.models.course_group import CourseGroup
from app.models.course_suspension import CourseSuspension
from app.models.module import Module, ModuleQuizQuestion, ModuleType
from app.models.org import Org
from app.models.quiz_attempt import QuizAttempt
from app.models.skill import Skill
from app.models.team import Team
from app.models.team_membership import TeamMembership
from app.models.user import RoleName, User
from app.schemas.course import (
    AttemptOverrideOut, BulkEnrolEnrolledRow, BulkEnrolGroupNotFoundRow, BulkEnrolResult, BulkEnrolSkippedRow, CalendarItemOut, CatalogCourseOut,
    BulkUnenrolRemovedRow, BulkUnenrolResult, BulkUnenrolSkippedRow,
    CourseGroupAdminOut, CourseGroupAssignIn, CourseGroupCreateIn,
    CourseGroupIn, CourseGroupOut, CourseGroupUpdate, CourseListItem, CourseModuleProgressOut, DueOverrideOut,
    CourseSuspensionOut,
    EnrolledLearnerOut,
    GradableModuleOut, GradebookOut, GradebookRowOut, LearnerCourseOut, LearnerModuleOut, LearnerModuleProgressOut,
    ModuleCreate, ModuleProgressCellOut, ModuleSummaryOut, ModuleUpdate, MyCourseItem, QuizAttemptOut,
)
from app.schemas.question import QuestionLearnerOut
# Real per-learner progress (ModuleProgress-backed) lives in
# learn_service — reused here rather than reimplemented so the
# course list/detail views and the /api/v1/learn/* endpoints never
# disagree about what "completed" means.
from app.services import coupon_service
from app.services import course_rating_service, learn_service as progress_svc
from app.services import scorm_service, storage_service
from app.services.permission_service import visible_team_ids


class CourseLimitReached(ValueError):
    """Raised by enforce_course_limit — same ValueError-subclass shape as
    invite_service.SeatLimitReached, so a caller's plain `except
    ValueError` still works unchanged."""


async def enforce_course_limit(db: AsyncSession, org_id: uuid.UUID) -> None:
    """Blocks creating a new course once an org is at its plan's course
    cap — the course-count mirror of invite_service's seat-limit check.
    org.course_limit of None means unlimited (Enterprise's plan
    default — see Org model/PLAN_COURSE_LIMITS), so nothing is counted
    in that case. Called from every place a NEW course row can appear:
    create_course, duplicate_course, import_course_snapshot."""
    org = (await db.execute(select(Org).where(Org.id == org_id))).scalar_one_or_none()
    if org is None or org.course_limit is None:
        return
    count = await db.execute(select(func.count(Course.id)).where(Course.org_id == org_id))
    if count.scalar_one() >= org.course_limit:
        raise CourseLimitReached(
            f"{org.name} has reached its {org.course_limit}-course limit for its {org.plan.value} plan — "
            "archive/delete a course, or ask your platform admin to raise the limit."
        )


async def _validate_ids_belong_to_org(db: AsyncSession, model, ids: list[uuid.UUID], org_id: uuid.UUID, label: str) -> None:
    if not ids:
        return
    result = await db.execute(select(model.id).where(model.id.in_(ids), model.org_id == org_id))
    found = {row[0] for row in result.all()}
    missing = set(ids) - found
    if missing:
        raise HTTPException(status_code=400, detail=f"Unknown {label} id(s): {', '.join(str(m) for m in missing)}")


async def _would_create_cycle(db: AsyncSession, course_id: uuid.UUID, candidate_prereq_ids: list[uuid.UUID]) -> bool:
    """True if setting course_id's prerequisites to candidate_prereq_ids
    would create a cycle anywhere in the prerequisite graph — i.e. one of
    the candidates (transitively, through ITS OWN prerequisites) already
    depends on course_id. Plain BFS over prerequisite_course_ids edges;
    a course catalogue is small enough that one query per visited node
    is fine, same N+1-is-fine convention as list_enrolled/list_gradebook."""
    seen: set[uuid.UUID] = set()
    queue = list(candidate_prereq_ids)
    while queue:
        pid = queue.pop()
        if pid == course_id:
            return True
        if pid in seen:
            continue
        seen.add(pid)
        row = (await db.execute(select(Course.prerequisite_course_ids).where(Course.id == pid))).scalar_one_or_none()
        queue.extend(row or [])
    return False


async def _participant_counts(db: AsyncSession, org_id: uuid.UUID, courses: list[Course]) -> dict[uuid.UUID, int]:
    """How many people would show up on each course's own Participants list
    (see _course_participants) — direct/team assignment, every Org/Super
    Admin in the org, and this course's own teachers — computed in one
    query for every course in the list rather than one query per course,
    since the admin course-list card is a hot path."""
    users = (await db.execute(select(User.id, User.role).where(User.org_id == org_id))).all()
    membership_rows = await db.execute(
        select(TeamMembership.user_id, TeamMembership.team_id)
        .join(User, User.id == TeamMembership.user_id)
        .where(User.org_id == org_id)
    )
    teams_by_user: dict[uuid.UUID, set[uuid.UUID]] = {}
    for user_id, team_id in membership_rows.all():
        teams_by_user.setdefault(user_id, set()).add(team_id)
    counts: dict[uuid.UUID, int] = {}
    for course in courses:
        assigned_users = set(course.assigned_user_ids or [])
        assigned_teams = set(course.assigned_team_ids or [])
        teachers = set(course.teacher_user_ids or [])
        counts[course.id] = sum(
            1 for user_id, role in users
            # A user assigned via several of their own teams to the
            # same course still counts once — this is a membership
            # check ("do any of their teams intersect"), not a sum over
            # team assignments.
            if user_id in assigned_users
            or bool(teams_by_user.get(user_id, set()) & assigned_teams)
            or role in (RoleName.ORG_ADMIN, RoleName.SUPER_ADMIN)
            or user_id in teachers
        )
    return counts


async def list_courses(db: AsyncSession, org_id: uuid.UUID) -> list[CourseListItem]:
    result = await db.execute(
        select(Course, Category.name.label("category_name"), func.count(Module.id).label("module_count"))
        .outerjoin(Category, Course.category_id == Category.id)
        .outerjoin(Module, Module.course_id == Course.id)
        .where(Course.org_id == org_id)
        .group_by(Course.id, Category.name)
    )
    rows = result.all()
    ratings_by_id = await course_rating_service.badge_averages(db, [r[0].id for r in rows])
    enrolled_by_id = await _participant_counts(db, org_id, [r[0] for r in rows])
    items = []
    for course, category_name, module_count in rows:
        rating_average, rating_count = ratings_by_id.get(course.id, (None, 0))
        items.append(CourseListItem(
            id=course.id, title=course.title, category_id=course.category_id, category_name=category_name,
            duration_label=course.duration_label, module_count=module_count,
            assigned_team_count=len(course.assigned_team_ids or []),
            enrolled_count=enrolled_by_id.get(course.id, 0),
            opens_at=course.opens_at, closes_at=course.closes_at, published=course.published,
            cover_image_url=storage_service.presigned_get_url(course.cover_image_key) if course.cover_image_key else None,
            rating_average=rating_average, rating_count=rating_count, teacher_user_ids=course.teacher_user_ids or [],
        ))
    return items


def _assigned_to(user: User) -> list:
    """SQL conditions meaning "this course is assigned to this user" — directly
    or through their team. The caller ORs them together.

    Uses the ARRAY column's own .any(value) comparator rather than the
    any_(column) == literal free function — the latter can't infer the
    bind parameter's type from a bare literal on the left and silently
    binds it as BOOLEAN instead of UUID, which asyncpg then rejects at
    execute time ("Not a boolean value: UUID(...)")."""
    conditions = [Course.assigned_user_ids.any(user.id)]
    # Every team this user belongs to (not just their primary team_id) —
    # being assigned via 2 of them still only ORs in 2 conditions that
    # both point at the same course, never a second enrolment.
    for t in user.teams:
        conditions.append(Course.assigned_team_ids.any(t.id))
    return conditions


async def list_my_courses(db: AsyncSession, user: User) -> list[MyCourseItem]:
    """Courses assigned to this user — through their team or directly to
    them. Always scoped to the user's own org."""
    result = await db.execute(
        select(Course, Category.name.label("category_name"), func.count(Module.id).label("module_count"))
        .outerjoin(Category, Course.category_id == Category.id)
        # Only published modules count here — a learner's course card
        # shouldn't advertise a module they can't actually see yet (see
        # Module.published's docstring). The ON-clause condition (not a
        # WHERE) keeps the outer join's "0 modules" courses intact.
        .outerjoin(Module, (Module.course_id == Course.id) & (Module.published == True))  # noqa: E712
        # A draft course (see Course.published's docstring) doesn't exist
        # for a learner at all yet, even if it's already assigned to
        # them — same "not even as a locked placeholder" rule as a draft
        # module.
        .where(Course.org_id == user.org_id, Course.published == True, or_(*_assigned_to(user)))  # noqa: E712
        .group_by(Course.id, Category.name)
        .order_by(Course.title)
    )
    rows = result.all()
    # modules isn't eagerly joined by the aggregate query above, so pull each
    # course's modules (already lazy="selectin" on the model) for the real
    # progress calculation rather than trusting module_count alone.
    courses = (await db.execute(
        select(Course).where(Course.id.in_([r[0].id for r in rows]))
    )).scalars().all()
    courses_by_id = {c.id: c for c in courses}
    done = await progress_svc.completed_map(db, user.id)

    # Every prerequisite course any of these courses point to, fetched in
    # one batch rather than per-course — a learner's course list is the
    # hottest path in the app, so this stays one extra query total, not N.
    # Most prerequisites are themselves among the learner's own assigned
    # courses (already in courses_by_id); only the ones that aren't need
    # a second query.
    all_prereq_ids = {pid for c in courses for pid in (c.prerequisite_course_ids or [])}
    missing_prereq_ids = all_prereq_ids - set(courses_by_id)
    prereq_by_id = dict(courses_by_id)
    if missing_prereq_ids:
        extra = (await db.execute(select(Course).where(Course.id.in_(missing_prereq_ids)))).scalars().all()
        prereq_by_id.update({c.id: c for c in extra})

    ratings_by_id = await course_rating_service.badge_averages(db, [r[0].id for r in rows])

    out = []
    for course, category_name, module_count in rows:
        pct, _, _ = progress_svc.course_progress(courses_by_id[course.id], done)
        prereqs = [prereq_by_id[pid] for pid in (course.prerequisite_course_ids or []) if pid in prereq_by_id]
        locked, locked_reason = progress_svc.course_locked(course, prereqs, done)
        rating_average, rating_count = ratings_by_id.get(course.id, (None, 0))
        out.append(MyCourseItem(
            id=course.id, title=course.title, category_id=course.category_id, category_name=category_name,
            duration_label=course.duration_label, module_count=module_count,
            assigned_team_count=len(course.assigned_team_ids or []),
            opens_at=course.opens_at, closes_at=course.closes_at,
            cover_image_url=storage_service.presigned_get_url(course.cover_image_key) if course.cover_image_key else None,
            progress_pct=pct, locked=locked, locked_reason=locked_reason,
            rating_average=rating_average, rating_count=rating_count,
        ))
    return out


async def get_my_course(db: AsyncSession, course_id: uuid.UUID, user: User) -> LearnerCourseOut:
    """One assigned course in its learner-safe shape (no quiz answers).
    A course that exists but isn't assigned to this user is a 404, same as
    one that doesn't exist — so ids can't be probed."""
    result = await db.execute(
        # Same draft gate as list_my_courses — a course in draft is a 404
        # for a learner, identical to one that isn't assigned to them at
        # all, so a direct-link guess can't tell the two apart.
        select(Course).where(Course.id == course_id, Course.org_id == user.org_id, Course.published == True, or_(*_assigned_to(user)))  # noqa: E712
    )
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return await _build_learner_course_out(db, course, user)


async def _build_learner_course_out(db: AsyncSession, course: Course, user: User) -> LearnerCourseOut:
    """Shared by get_my_course (a real learner, already assignment- and
    published-gated by the caller) and course_preview_service's preview
    (an Org Admin/teacher walking through ANY course in their org, draft
    or not, regardless of assignment) — same learner-facing shape either
    way, built off whichever `user` it's asked for."""
    done = await progress_svc.completed_map(db, user.id)
    attempts = await progress_svc.attempts_used_map(db, user.id)
    overrides = await progress_svc.attempt_overrides_map(db, user.id)
    watch_progress = await progress_svc.watch_progress_map(db, user.id)
    scorm_progress = await progress_svc.scorm_progress_map(db, user.id)
    pct, completed_count, _ = progress_svc.course_progress(course, done)

    # Prerequisites / learning paths — an unmet prerequisite locks the
    # WHOLE course, overriding each module's own sequential_unlock/
    # restrictions check below (there's no point reporting "finish
    # module 2 first" on a course the learner can't even start yet).
    prereq_courses = await progress_svc._prereq_courses(db, course)
    course_is_locked, course_lock_reason = progress_svc.course_locked(course, prereq_courses, done)

    modules = []
    for m in course.modules:
        # A draft module (see Module.published) — still being authored,
        # never explicitly saved yet — doesn't exist for the learner at
        # all, not even as a locked placeholder.
        if not m.published:
            continue
        # sequential_unlock and this module's own restrictions both gate
        # actual content, not just the "mark complete" click — a locked
        # module shows up in the list (so the learner can see what's
        # coming and why it's locked) but with no file to open and no
        # quiz questions to answer.
        if course_is_locked:
            locked, lock_reason = True, course_lock_reason
        else:
            locked, lock_reason = progress_svc.module_locked(course, m, done, user)
        modules.append(LearnerModuleOut(
            id=m.id, title=m.title, type=m.type, position=m.position, required=m.required, threshold=m.threshold,
            default_quiz_language=m.default_quiz_language,
            file_url=(
                None if locked else
                storage_service.presigned_get_url(m.file_key) if (m.file_key and m.type != ModuleType.SCORM) else m.file_url
            ),
            file_name=m.file_name, file_size_label=m.file_size_label,
            scorm_launch_path=None if locked else m.scorm_launch_path, scorm_version=m.scorm_version,
            scorm_completion_view=m.scorm_completion_view, scorm_completion_passed=m.scorm_completion_passed,
            scorm_completion_completed=m.scorm_completion_completed, scorm_completion_graded=m.scorm_completion_graded,
            instructions=m.instructions, skill_count=len(m.skill_ids or []),
            questions=[] if locked else [QuestionLearnerOut.model_validate(q) for q in (m.questions or [])],
            completed=m.id in done,
            score=done[m.id].score if m.id in done else None,
            locked=locked,
            lock_reason=lock_reason,
            # Effective for THIS learner — folds in their own
            # ModuleAttemptOverride grant (if any), so the frontend never
            # needs to know overrides exist at all; it just sees a bigger
            # allowance for whoever got one. See learn_service._retake_gate.
            retake_enabled=m.retake_enabled or overrides.get(m.id, 0) > 0,
            retake_limit=progress_svc._retake_gate(m, overrides.get(m.id, 0)),
            attempts_used=attempts.get(m.id, 0),
            watch_furthest_pct=watch_progress[m.id].furthest_pct if m.id in watch_progress else 0,
            watch_answered_question_ids=(
                [uuid.UUID(qid) for qid in watch_progress[m.id].answers_json.keys()] if m.id in watch_progress else []
            ),
            scorm_cmi=scorm_progress[m.id].cmi_data if m.id in scorm_progress else {},
        ))
    return LearnerCourseOut(
        id=course.id, title=course.title, description=course.description,
        category_id=course.category_id, category_name=course.category.name if course.category else None,
        duration_label=course.duration_label, module_count=len(modules),
        assigned_team_count=len(course.assigned_team_ids or []),
        opens_at=course.opens_at, closes_at=course.closes_at,
        progress_pct=pct, modules=modules, completed_module_count=completed_count,
        locked=course_is_locked, locked_reason=course_lock_reason,
    )


async def get_course_or_404(db: AsyncSession, course_id: uuid.UUID, org_id: uuid.UUID) -> Course:
    from fastapi import HTTPException
    result = await db.execute(select(Course).where(Course.id == course_id, Course.org_id == org_id))
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    # category_name isn't a DB column (see CourseOut) — it's set here as a
    # plain transient attribute, read straight off the now selectin-loaded
    # `category` relationship, rather than a second query.
    course.category_name = course.category.name if course.category else None
    # self_enrol_required_course_title — same transient-attribute pattern,
    # one extra query only when the restriction is actually set.
    course.self_enrol_required_course_title = None
    if course.self_enrol_required_course_id:
        course.self_enrol_required_course_title = (
            await db.execute(select(Course.title).where(Course.id == course.self_enrol_required_course_id))
        ).scalar_one_or_none()
    return course


async def assign_course(db: AsyncSession, course: Course, team_ids: list[uuid.UUID], user_ids: list[uuid.UUID]) -> Course:
    """Union-merge, never replace — assigning to a new team must never silently unassign an existing one."""
    if course.closes_at is not None and datetime.now(timezone.utc) > course.closes_at:
        raise HTTPException(status_code=400, detail="This course is closed — it can't be assigned to anyone new")
    course.assigned_team_ids = list(set(course.assigned_team_ids or []) | set(team_ids))
    course.assigned_user_ids = list(set(course.assigned_user_ids or []) | set(user_ids))
    await db.commit()
    # db.refresh() only reloads plain columns, not relationships, even
    # with lazy="selectin" — so re-fetching through the same helper the
    # GET endpoint uses is what actually keeps modules/category_name
    # populated in the response (see get_course_or_404's note above).
    return await get_course_or_404(db, course.id, course.org_id)


async def bulk_enrol_from_csv(
    db: AsyncSession, course: Course, org_id: uuid.UUID, file_bytes: bytes,
    separator: str, encoding: str, enclosure: str, mapping: list[str],
) -> BulkEnrolResult:
    """Moodle-style "upload users" bulk enrolment: an admin exports a CSV
    of users who ALREADY have an account in this org (from their HRIS, a
    spreadsheet of new joiners, whatever) and maps each column to one of
    a fixed set of fields. This only MATCHES rows to existing users and
    merge-assigns them to the course (same never-replace semantics as
    assign_course above) — it never creates a new account; that's
    invite_service.bulk_invite_from_csv's job, a deliberately separate
    feature with its own fixed-header CSV format.

    No header row — every row is data, same convention as Moodle's own
    bulk-enrolment CSV and what the column-mapping UI above it assumes.
    "country" can be mapped but isn't used for matching or validation —
    it's accepted so the UI can offer the same column choices an admin
    expects from a Moodle-shaped export, with no effect yet.

    A "group" column names one of this course's own existing CourseGroup
    rows (see that model's docstring) by its exact name, case-insensitive
    — never auto-created from the CSV, since a group also carries its
    own due date/module-restriction meaning the admin set up on purpose.
    A row whose group name doesn't match anything still enrols the user
    normally; only that row's own group membership is skipped (see
    BulkEnrolGroupNotFoundRow).
    """
    if "username" not in mapping and "email" not in mapping:
        raise HTTPException(status_code=400, detail="Map at least one column to Username or Email so rows can be matched to a user")

    try:
        text = file_bytes.decode(encoding)
    except (LookupError, UnicodeDecodeError) as e:
        raise HTTPException(status_code=400, detail=f"Couldn't read the file as {encoding}: {e}")

    try:
        rows = list(csv.reader(io.StringIO(text), delimiter=separator, quotechar=enclosure or '"'))
    except csv.Error as e:
        raise HTTPException(status_code=400, detail=f"Couldn't parse this CSV: {e}")

    username_col = mapping.index("username") if "username" in mapping else None
    email_col = mapping.index("email") if "email" in mapping else None
    role_col = mapping.index("role") if "role" in mapping else None
    group_col = mapping.index("group") if "group" in mapping else None

    def cell(row: list[str], col: int | None) -> str:
        return row[col].strip() if col is not None and len(row) > col else ""

    # One batch query for every candidate value in the file, rather than
    # a query per row.
    usernames = {cell(r, username_col) for r in rows} - {""}
    emails = {cell(r, email_col).lower() for r in rows} - {""}
    candidates: list[User] = []
    if usernames or emails:
        conditions = []
        if usernames:
            conditions.append(User.username.in_(usernames))
        if emails:
            conditions.append(func.lower(User.email).in_(emails))
        result = await db.execute(select(User).where(User.org_id == org_id, or_(*conditions)))
        candidates = list(result.scalars().all())
    by_username = {u.username: u for u in candidates}
    by_email = {u.email.lower(): u for u in candidates}

    # Only looked up when the admin actually mapped a Group column —
    # every other import skips this query entirely.
    groups_by_name_lower: dict[str, CourseGroup] = {}
    if group_col is not None:
        groups_result = await db.execute(select(CourseGroup).where(CourseGroup.course_id == course.id))
        groups_by_name_lower = {g.name.strip().lower(): g for g in groups_result.scalars().all()}

    matched_user_ids: set[uuid.UUID] = set()
    matched_users_by_id: dict[uuid.UUID, User] = {}
    teacher_user_ids: set[uuid.UUID] = set()
    skipped: list[BulkEnrolSkippedRow] = []
    groups_not_found: list[BulkEnrolGroupNotFoundRow] = []
    # Which existing group (by id) each matched user ends up in, if any
    # — collected across all rows so every group's member_user_ids is
    # updated once at the end, not once per row.
    user_group_name: dict[uuid.UUID, str] = {}
    group_member_additions: dict[uuid.UUID, set[uuid.UUID]] = {}

    for i, row in enumerate(rows, start=1):
        if not any(c.strip() for c in row):
            continue  # a blank line — not an error, just nothing to do

        username_val = cell(row, username_col)
        email_val = cell(row, email_col).lower()

        user = None
        if username_val:
            user = by_username.get(username_val)
            if user and email_val and user.email.lower() != email_val:
                skipped.append(BulkEnrolSkippedRow(row_number=i, reason=f'"{email_val}" isn\'t this account\'s email on file'))
                continue
        elif email_val:
            user = by_email.get(email_val)

        if user is None:
            skipped.append(BulkEnrolSkippedRow(row_number=i, reason=f'No user found matching "{username_val or email_val or "(blank)"}" in this org'))
            continue

        matched_user_ids.add(user.id)
        matched_users_by_id[user.id] = user
        if role_col is not None and cell(row, role_col).lower() in ("teacher", "instructor"):
            teacher_user_ids.add(user.id)

        group_val = cell(row, group_col)
        if group_val:
            group = groups_by_name_lower.get(group_val.lower())
            if group is None:
                groups_not_found.append(BulkEnrolGroupNotFoundRow(row_number=i, group_name=group_val))
            else:
                user_group_name[user.id] = group.name
                group_member_additions.setdefault(group.id, set()).add(user.id)

    if matched_user_ids:
        await assign_course(db, course, [], list(matched_user_ids))
        for uid in teacher_user_ids:
            await set_participant_role(db, course, uid, "teacher")

    if group_member_additions:
        groups_by_id = {g.id: g for g in groups_by_name_lower.values()}
        for group_id, user_ids_to_add in group_member_additions.items():
            group = groups_by_id[group_id]
            group.member_user_ids = list(set(group.member_user_ids or []) | user_ids_to_add)
        await db.commit()

    enrolled = [
        BulkEnrolEnrolledRow(
            user_id=uid, name=matched_users_by_id[uid].full_name, email=matched_users_by_id[uid].email,
            promoted_to_teacher=uid in teacher_user_ids, group_name=user_group_name.get(uid),
        )
        for uid in matched_user_ids
    ]

    return BulkEnrolResult(
        total_rows=len(rows), enrolled_count=len(matched_user_ids),
        promoted_to_teacher_count=len(teacher_user_ids), grouped_count=len(user_group_name),
        enrolled=enrolled, skipped=skipped, groups_not_found=groups_not_found,
    )


def _is_removable_participant(course: Course, user: User) -> bool:
    """Whether this user has something on THIS course that remove/unenrol
    can actually take away: direct assignment (Course.assigned_user_ids)
    OR a Teacher entry (Course.teacher_user_ids) — either one is enough,
    and both get cleared together when they do (see _remove_participants)
    so "remove" always means "not a participant here anymore", never
    "still listed, just demoted". A user who's a participant only via
    their team, or as an Org/Super Admin (see _course_participants), has
    neither — there's nothing here to remove them from."""
    return user.id in (course.assigned_user_ids or []) or user.id in (course.teacher_user_ids or [])


def _is_current_participant(course: Course, user: User) -> bool:
    """Whether this user shows up on the Participants list at all right
    now — direct/team assignment, this course's own Teacher, or an
    Org/Super Admin (see _course_participants) — used to stop Suspend
    being pointed at someone with no relationship to this course. Wider
    than _is_removable_participant on purpose: suspending (reversible,
    just a temporary access block) makes sense for a team-assigned
    learner or an Org Admin too, unlike removing them outright."""
    if _is_removable_participant(course, user):
        return True
    assigned_team_ids = set(course.assigned_team_ids or [])
    if any(t.id in assigned_team_ids for t in user.teams):
        return True
    return user.role in (RoleName.ORG_ADMIN, RoleName.SUPER_ADMIN)


def _not_removable_reason(course: Course, user: User) -> str:
    assigned_team_ids = set(course.assigned_team_ids or [])
    if any(t.id in assigned_team_ids for t in user.teams):
        return f"{user.full_name} is only enrolled in this course via their team — remove them from the team, or unassign the team from this course, instead"
    if user.role in (RoleName.ORG_ADMIN, RoleName.SUPER_ADMIN):
        return f"{user.full_name} is an Org/Super Admin — they always have access to every course and can't be removed here"
    return f"{user.full_name} isn't enrolled in this course"


async def _remove_participants(db: AsyncSession, course: Course, user_ids: set[uuid.UUID]) -> None:
    """Un-assigns every given (already-confirmed-removable, see
    _is_removable_participant) user id from this course — direct
    assignment AND Teacher status, whichever they had — and cleans up
    what they leave behind on this course: their membership in any of
    this course's own CourseGroups, and their personal
    CourseDueOverride row, if either exists — both are course-scoped
    and meaningless once they're not enrolled, same as what happens if
    that course is ever reasoned about via _effective_due/
    _course_participants. Commits."""
    if not user_ids:
        return
    course.assigned_user_ids = [uid for uid in (course.assigned_user_ids or []) if uid not in user_ids]
    course.teacher_user_ids = [uid for uid in (course.teacher_user_ids or []) if uid not in user_ids]

    for group in course.groups or []:
        if any(uid in user_ids for uid in (group.member_user_ids or [])):
            group.member_user_ids = [uid for uid in (group.member_user_ids or []) if uid not in user_ids]

    overrides_result = await db.execute(
        select(CourseDueOverride).where(CourseDueOverride.course_id == course.id, CourseDueOverride.user_id.in_(user_ids))
    )
    for override in overrides_result.scalars().all():
        await db.delete(override)

    await db.commit()


async def remove_participant(db: AsyncSession, course: Course, user: User) -> bool:
    """The Participants list's single-row "Remove" action — unenrols just
    this one user from this course (see _remove_participants), WITHOUT
    touching their account anywhere else. Returns False (does nothing)
    if they're not actually removable here — see
    _is_removable_participant; the caller decides what to tell the admin
    in that case."""
    if not _is_removable_participant(course, user):
        return False
    await _remove_participants(db, course, {user.id})
    return True


async def bulk_unenrol_from_csv(
    db: AsyncSession, course: Course, org_id: uuid.UUID, file_bytes: bytes,
    separator: str, encoding: str, enclosure: str, mapping: list[str],
) -> BulkUnenrolResult:
    """The reverse of bulk_enrol_from_csv above, same CSV shape and same
    column-mapping UI/workflow (no header row, Username/Email mandatory
    to match a row to a user, Country accepted-but-unused) — but this
    only ever un-assigns a row's matched user from the course, nothing
    else gets read from the row (no role/group columns, since there's
    nothing left to set once someone's leaving).

    Removes whatever this course's own direct assignment/Teacher status
    (Course.assigned_user_ids/teacher_user_ids) a row's matched user has
    — see _is_removable_participant/_remove_participants. A user who's
    only a participant via their team, or as an Org/Super Admin (see
    _course_participants), has neither; that row is skipped with a
    reason rather than silently doing nothing or reaching for a
    team-unassign this feature was never asked to do.
    """
    if "username" not in mapping and "email" not in mapping:
        raise HTTPException(status_code=400, detail="Map at least one column to Username or Email so rows can be matched to a user")

    try:
        text = file_bytes.decode(encoding)
    except (LookupError, UnicodeDecodeError) as e:
        raise HTTPException(status_code=400, detail=f"Couldn't read the file as {encoding}: {e}")

    try:
        rows = list(csv.reader(io.StringIO(text), delimiter=separator, quotechar=enclosure or '"'))
    except csv.Error as e:
        raise HTTPException(status_code=400, detail=f"Couldn't parse this CSV: {e}")

    username_col = mapping.index("username") if "username" in mapping else None
    email_col = mapping.index("email") if "email" in mapping else None

    def cell(row: list[str], col: int | None) -> str:
        return row[col].strip() if col is not None and len(row) > col else ""

    usernames = {cell(r, username_col) for r in rows} - {""}
    emails = {cell(r, email_col).lower() for r in rows} - {""}
    candidates: list[User] = []
    if usernames or emails:
        conditions = []
        if usernames:
            conditions.append(User.username.in_(usernames))
        if emails:
            conditions.append(func.lower(User.email).in_(emails))
        result = await db.execute(select(User).where(User.org_id == org_id, or_(*conditions)))
        candidates = list(result.scalars().all())
    by_username = {u.username: u for u in candidates}
    by_email = {u.email.lower(): u for u in candidates}

    removed_user_ids: set[uuid.UUID] = set()
    removed_users_by_id: dict[uuid.UUID, User] = {}
    skipped: list[BulkUnenrolSkippedRow] = []

    for i, row in enumerate(rows, start=1):
        if not any(c.strip() for c in row):
            continue  # a blank line — not an error, just nothing to do

        username_val = cell(row, username_col)
        email_val = cell(row, email_col).lower()

        user = None
        if username_val:
            user = by_username.get(username_val)
            if user and email_val and user.email.lower() != email_val:
                skipped.append(BulkUnenrolSkippedRow(row_number=i, reason=f'"{email_val}" isn\'t this account\'s email on file'))
                continue
        elif email_val:
            user = by_email.get(email_val)

        if user is None:
            skipped.append(BulkUnenrolSkippedRow(row_number=i, reason=f'No user found matching "{username_val or email_val or "(blank)"}" in this org'))
            continue

        if not _is_removable_participant(course, user):
            skipped.append(BulkUnenrolSkippedRow(row_number=i, reason=_not_removable_reason(course, user)))
            continue

        removed_user_ids.add(user.id)
        removed_users_by_id[user.id] = user

    await _remove_participants(db, course, removed_user_ids)

    removed = [
        BulkUnenrolRemovedRow(user_id=uid, name=removed_users_by_id[uid].full_name, email=removed_users_by_id[uid].email)
        for uid in removed_user_ids
    ]

    return BulkUnenrolResult(
        total_rows=len(rows), removed_count=len(removed_user_ids),
        removed=removed, skipped=skipped,
    )


async def _assert_unique_module_title(db: AsyncSession, course_id: uuid.UUID, title: str, exclude_module_id: uuid.UUID | None = None) -> None:
    """A module's title doubles as its identifying "shortname" in the
    course-completion picker (More tab — "Watch video - Intro", etc.), so
    two modules on the same course can't share one case-insensitively —
    an admin picking from that list would otherwise have no way to tell
    which one they actually meant."""
    stmt = select(Module.id).where(Module.course_id == course_id, func.lower(Module.title) == title.strip().lower())
    if exclude_module_id is not None:
        stmt = stmt.where(Module.id != exclude_module_id)
    clash = (await db.execute(stmt)).first()
    if clash:
        raise HTTPException(status_code=400, detail=f'Another module on this course is already named "{title.strip()}" — module names must be unique.')


async def add_module(db: AsyncSession, course: Course, body: ModuleCreate) -> Module:
    await _assert_unique_module_title(db, course.id, body.title)
    result = await db.execute(select(func.max(Module.position)).where(Module.course_id == course.id))
    max_position = result.scalar() or 0
    module = Module(
        course_id=course.id, title=body.title, type=body.type,
        required=body.required, threshold=body.threshold, position=max_position + 1,
        retake_enabled=body.retake_enabled, retake_limit=body.retake_limit,
        default_quiz_language=body.default_quiz_language,
        # Starts as a draft — invisible to any learner (see Module.published's
        # docstring and learn_service's ordered_modules/_counted_modules) —
        # until the admin's first explicit Save on it, in update_module below.
        published=False,
    )
    db.add(module)
    await db.commit()
    # Not db.refresh() — see get_course_or_404's note; it doesn't reload
    # relationships (here, `questions`), only plain columns.
    return await _get_module_with_questions(db, module.id)


async def update_module(db: AsyncSession, module: Module, body: ModuleUpdate, org_id: uuid.UUID) -> Module:
    if body.skill_ids is not None:
        await _validate_ids_belong_to_org(db, Skill, body.skill_ids, org_id, "skill")
    if body.badge_ids is not None:
        await _validate_ids_belong_to_org(db, Badge, body.badge_ids, org_id, "badge")
    if body.title is not None and body.title.strip().lower() != module.title.strip().lower():
        await _assert_unique_module_title(db, module.course_id, body.title, exclude_module_id=module.id)

    data = body.model_dump(exclude_unset=True, exclude={"questions", "restrictions"})
    for key, value in data.items():
        setattr(module, key, value)

    # Draft -> published gate (see Module.published's docstring): an
    # explicit `published` in the request always wins (lets the admin
    # manually un/republish). Otherwise, any ordinary explicit Save
    # finishes the "being authored" state — a still-draft module flips to
    # published the moment it's saved at all, matching "jab module ban
    # kar save ho tab learner ko dikhe" rather than requiring a separate
    # publish step on top of the Save button that already exists.
    if "published" not in data and not module.published:
        module.published = True

    if body.restrictions is not None:
        # mode="json" so each restriction's opens_at/closes_at/module_id
        # land as plain JSON-safe strings in the JSONB column — see
        # ModuleRestrictionIn's docstring for the shapes this stores, and
        # learn_service._restriction_reason for how they're read back.
        module.restrictions = [r.model_dump(mode="json", exclude_none=True) for r in body.restrictions]

    if body.questions is not None:
        # The module's resolved type after this PATCH — body.type if it's
        # changing type in the same request, else whatever it already is.
        resolved_type = body.type if body.type is not None else module.type
        if resolved_type is ModuleType.WATCH:
            for q in body.questions:
                if q.trigger_time_sec is None:
                    raise HTTPException(status_code=400, detail="Every in-video question needs a trigger_time_sec")
                if q.image_key or any(o.image_key for o in q.options):
                    raise HTTPException(status_code=400, detail="Picture questions can't be used in-video — remove the image")
        else:
            for q in body.questions:
                if q.trigger_time_sec is not None:
                    raise HTTPException(status_code=400, detail="trigger_time_sec only applies to WATCH modules")

        # Replace the full question set rather than diffing — authoring UI always
        # sends the complete list back on save, same as the frontend's own state model.
        for q in list(module.questions):
            await db.delete(q)
        for i, q in enumerate(body.questions):
            db.add(ModuleQuizQuestion(
                module_id=module.id, position=i, type=q.type, text=q.text, image_key=q.image_key,
                options_json=[o.model_dump() for o in q.options],
                correct_option_id=q.correct_option_id, accepted_answers=q.accepted_answers,
                trigger_time_sec=q.trigger_time_sec, timer_seconds=q.timer_seconds, points=q.points,
            ))

    await db.commit()
    return await _get_module_with_questions(db, module.id)


async def _get_module_with_questions(db: AsyncSession, module_id: uuid.UUID) -> Module:
    result = await db.execute(select(Module).where(Module.id == module_id))
    module = result.scalar_one()
    # expire_on_commit=False means a module already loaded earlier in this
    # request (its `questions` relationship already populated as whatever
    # it was then) won't pick up rows added/removed since — the identity
    # map just hands back the same object. Explicitly refreshing the
    # relationship re-runs its selectin load so callers always see the
    # current question set, not a stale one from before their own edit.
    await db.refresh(module, attribute_names=["questions"])
    return module


_MODULE_COMPONENT = {ModuleType.WATCH: "mod_watch", ModuleType.READ: "mod_read"}


async def upload_module_content(db: AsyncSession, module: Module, file, org_id: uuid.UUID, user: User) -> Module:
    """Uploads a WATCH (video) or READ (PDF/DOC/PPT) module's real file
    through the `files` dedup ledger (storage_service.store_file) and
    points the module at it. Replacing the file re-uses this module's one
    content slot (component/filearea/itemid, not filename — see
    storage_service._pathnamehash), so a re-upload updates the same
    `files` row and the old content is garbage-collected if nothing else
    references it, rather than silently piling up in riolmsdata."""
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    storage_service.validate_upload(file, module.type.value, size)

    record = await storage_service.store_file(
        db, file, org_id=org_id, component=_MODULE_COMPONENT[module.type], filearea="content",
        itemid=module.id, user=user,
    )
    module.file_key = storage_service.file_key(record)
    module.file_name = file.filename
    module.file_size_label = storage_service.size_label(size)
    await db.commit()

    return await _get_module_with_questions(db, module.id)


async def remove_module_content(db: AsyncSession, module: Module) -> None:
    is_scorm = module.type == ModuleType.SCORM
    had_content = bool(module.file_key)
    module.file_key = None
    module.file_name = None
    module.file_size_label = None
    module.file_url = None
    module.scorm_launch_path = None
    module.scorm_version = None
    await db.commit()
    if had_content:
        # SCORM is a whole package's worth of `files` rows sharing this
        # module's itemid (one per unpacked file, see upload_scorm_package);
        # a plain watch/read module has exactly one. Either way
        # delete_file_ref only physically removes a blob once no other
        # row anywhere still references its content.
        component = "mod_scorm" if is_scorm else _MODULE_COMPONENT[module.type]
        await storage_service.delete_file_ref(db, component=component, filearea="content" if not is_scorm else "package", itemid=module.id)
        # delete_file_ref only flushes (see storage_service) — without this
        # commit, its row deletions roll back when the request's session
        # closes even though the now-orphaned physical blob was already
        # deleted for real by the same call, leaving a dangling `files`
        # row pointing at nothing. Caught live: a first smoke-test run's
        # [f] step reported the GC as successful (correct inside that
        # transaction), but the row was still in Postgres on the next run.
        await db.commit()


async def upload_scorm_package(db: AsyncSession, module: Module, file, org_id: uuid.UUID, user: User) -> Module:
    """Unpacks a SCORM .zip and stores each unpacked file through the
    `files` dedup ledger — one row per file inside the package, all
    sharing this module's itemid, differentiated by filepath (its
    relative path inside the zip). Replaces any package the module
    already had: a re-upload's files overwrite the same slots where the
    relative paths match, and whatever's no longer present (file
    removed/renamed in the new package) is cleaned up explicitly below,
    not left as an orphaned row from the old package."""
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    if not (file.filename or "").lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="SCORM packages must be uploaded as a .zip")

    old_paths = await storage_service.list_slot_paths(db, component="mod_scorm", filearea="package", itemid=module.id)
    manifest = scorm_service.parse_zip(file, size)

    for entry_path, data in manifest.files:
        await storage_service.store_bytes(
            db, data, org_id=org_id, component="mod_scorm", filearea="package", itemid=module.id,
            filename=entry_path, filepath=entry_path, user=user,
        )

    # Any path the OLD package had that the NEW one doesn't gets dropped —
    # otherwise a renamed/removed asset from a prior upload would linger
    # in the ledger (and its blob, if nothing else references it) forever.
    new_paths = {p for p, _ in manifest.files}
    for stale_path in old_paths - new_paths:
        await storage_service.delete_file_ref_at(db, component="mod_scorm", filearea="package", itemid=module.id, filepath=stale_path)

    module.file_key = f"scorm/{module.id}"
    module.scorm_launch_path = manifest.launch_path
    module.scorm_version = manifest.version
    module.file_name = file.filename
    module.file_size_label = storage_service.size_label(size)
    await db.commit()

    return await _get_module_with_questions(db, module.id)


async def reorder_modules(db: AsyncSession, course: Course, ordered_ids: list[uuid.UUID]) -> None:
    modules_by_id = {m.id: m for m in course.modules}
    for i, module_id in enumerate(ordered_ids):
        if module_id in modules_by_id:
            modules_by_id[module_id].position = i
    await db.commit()


async def strip_skill_references(db: AsyncSession, skill_id: uuid.UUID, org_id: uuid.UUID) -> None:
    """Called by skill_service.delete_skill — a deleted skill must not linger in any module's tag list."""
    result = await db.execute(select(Module).join(Course).where(Course.org_id == org_id, Module.skill_ids.any(skill_id)))
    for module in result.scalars().all():
        module.skill_ids = [s for s in module.skill_ids if s != skill_id]
    await db.commit()


async def strip_badge_references(db: AsyncSession, badge_id: uuid.UUID, org_id: uuid.UUID) -> None:
    """Called by badge_service.delete_badge — mirrors strip_skill_references for both Course and Module badge_ids."""
    courses = await db.execute(select(Course).where(Course.org_id == org_id, Course.badge_ids.any(badge_id)))
    for course in courses.scalars().all():
        course.badge_ids = [b for b in course.badge_ids if b != badge_id]

    modules = await db.execute(select(Module).join(Course).where(Course.org_id == org_id, Module.badge_ids.any(badge_id)))
    for module in modules.scalars().all():
        module.badge_ids = [b for b in module.badge_ids if b != badge_id]

    await db.commit()


async def _due_overrides_map(db: AsyncSession, course_id: uuid.UUID) -> dict[uuid.UUID, datetime]:
    rows = await db.execute(
        select(CourseDueOverride.user_id, CourseDueOverride.due_at).where(CourseDueOverride.course_id == course_id)
    )
    return {user_id: due_at for user_id, due_at in rows.all()}


def _suspension_covers_now(suspended_from: datetime, suspended_until: datetime | None, now: datetime) -> bool:
    return suspended_from <= now and (suspended_until is None or suspended_until > now)


async def _suspended_user_ids_now(db: AsyncSession, course_id: uuid.UUID) -> set[uuid.UUID]:
    """Every user with a CourseSuspension row covering this exact instant
    on this course — one batch query for the whole Participants list,
    same convention as _due_overrides_map above, rather than a
    per-row is_suspended_now call."""
    now = datetime.now(timezone.utc)
    rows = await db.execute(
        select(CourseSuspension.user_id, CourseSuspension.suspended_from, CourseSuspension.suspended_until)
        .where(CourseSuspension.course_id == course_id)
    )
    return {user_id for user_id, suspended_from, suspended_until in rows.all() if _suspension_covers_now(suspended_from, suspended_until, now)}


async def is_suspended_now(db: AsyncSession, course_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """Single-user version of _suspended_user_ids_now — the access gate
    (learn_service.assigned_course_or_404) checks exactly one (course,
    user) pair per request, so this stays a narrow query rather than
    pulling the whole course's suspension list."""
    now = datetime.now(timezone.utc)
    rows = await db.execute(
        select(CourseSuspension.suspended_from, CourseSuspension.suspended_until)
        .where(CourseSuspension.course_id == course_id, CourseSuspension.user_id == user_id)
    )
    return any(_suspension_covers_now(suspended_from, suspended_until, now) for suspended_from, suspended_until in rows.all())


def _suspension_out(s: CourseSuspension, created_by_name: str, now: datetime) -> CourseSuspensionOut:
    return CourseSuspensionOut(
        id=s.id, course_id=s.course_id, user_id=s.user_id,
        suspended_from=s.suspended_from, suspended_until=s.suspended_until,
        created_by=s.created_by, created_by_name=created_by_name, created_at=s.created_at,
        active_now=_suspension_covers_now(s.suspended_from, s.suspended_until, now),
    )


async def suspend_participant(
    db: AsyncSession, course: Course, user: User, actor: User,
    suspended_from: datetime | None, suspended_until: datetime | None,
) -> CourseSuspensionOut:
    """Suspends one participant (any role shown on the Participants list —
    see CourseSuspension's docstring on why this isn't limited to the
    narrower "directly assigned" set remove_participant works with) from
    this one course, for a period. suspended_from defaults to now;
    suspended_until=None means indefinite, until end_suspension is
    called. Always INSERTS a new row — the history this course keeps for
    this learner is exactly its past CourseSuspension rows, never
    overwritten."""
    if not _is_current_participant(course, user):
        raise HTTPException(status_code=400, detail="This user isn't a participant on this course")
    now = datetime.now(timezone.utc)
    effective_from = suspended_from or now
    if suspended_until is not None and suspended_until <= effective_from:
        raise HTTPException(status_code=400, detail="The suspension's end date must be after its start date")
    if await is_suspended_now(db, course.id, user.id):
        raise HTTPException(status_code=400, detail="This person is already suspended from this course")

    suspension = CourseSuspension(
        org_id=course.org_id, course_id=course.id, user_id=user.id,
        suspended_from=effective_from, suspended_until=suspended_until, created_by=actor.id,
    )
    db.add(suspension)
    await db.commit()
    return _suspension_out(suspension, actor.full_name, now)


async def end_suspension(db: AsyncSession, course: Course, user_id: uuid.UUID) -> CourseSuspensionOut | None:
    """Ends whichever of this (course, user)'s CourseSuspension rows is
    currently covering now, by setting its suspended_until to this exact
    moment — the row itself stays, so it still shows in the history as
    "suspended from X to (when it was ended)" rather than being deleted.
    Returns None (does nothing) if nobody's currently suspended."""
    now = datetime.now(timezone.utc)
    rows = await db.execute(
        select(CourseSuspension).where(CourseSuspension.course_id == course.id, CourseSuspension.user_id == user_id)
    )
    active = next(
        (s for s in rows.scalars().all() if _suspension_covers_now(s.suspended_from, s.suspended_until, now)), None,
    )
    if active is None:
        return None
    active.suspended_until = now
    await db.commit()
    creator = (await db.execute(select(User).where(User.id == active.created_by))).scalar_one_or_none()
    return _suspension_out(active, creator.full_name if creator else "", now)


async def list_suspensions(db: AsyncSession, course: Course, user_id: uuid.UUID) -> list[CourseSuspensionOut]:
    """This one learner's full suspension history on this one course,
    most recent first — see CourseSuspension's docstring on why this is
    a log rather than a single row."""
    now = datetime.now(timezone.utc)
    rows = await db.execute(
        select(CourseSuspension, User.full_name)
        .join(User, User.id == CourseSuspension.created_by)
        .where(CourseSuspension.course_id == course.id, CourseSuspension.user_id == user_id)
        .order_by(CourseSuspension.suspended_from.desc())
    )
    return [_suspension_out(s, creator_name, now) for s, creator_name in rows.all()]


def _effective_due(course: Course, overrides: dict[uuid.UUID, datetime], user_id: uuid.UUID) -> tuple[datetime | None, bool]:
    """(due_at, overridden) for one learner on one course. Precedence:
    1. their own CourseDueOverride, if one is set (overridden=True) —
       always wins, same as before groups existed.
    2. the earliest due_at among any of this course's groups (see
       CourseGroup) they're a member of, if any group has one set
       (overridden=False — it's not a PERSONAL override, so the
       Participants editor's "Reset" link correctly stays hidden for it;
       to change it the admin edits the group, or the learner's own
       membership, not this row). The earliest, not the latest, wins when
       a learner is in more than one group with a due date — the
       strictest requirement applies, same "most specific wins" spirit
       as a personal override beating this.
    3. else the course's own closes_at (overridden=False), else None."""
    if user_id in overrides:
        return overrides[user_id], True
    group_dues = [
        g.due_at for g in (course.groups or [])
        if g.due_at is not None and user_id in (g.member_user_ids or [])
    ]
    if group_dues:
        return min(group_dues), False
    return course.closes_at, False


async def _course_participants(db: AsyncSession, course: Course) -> list[tuple[User, str | None, str, str]]:
    """Every user who should show up on this course's admin-facing lists
    (Participants / module-completion matrix / gradebook) — the shared
    resolution all three use:

    - a learner assigned to the course, directly or via their team
      (the Assign flow's "Individuals"/"Teams" — assigned_user_ids /
      assigned_team_ids);
    - every Org Admin / Super Admin in the org — they always have full
      "View Course" access to every course (see course_preview_service),
      and that access should be visible here too, as_role "learner" even
      though they keep their own admin capabilities everywhere else;
    - any of this course's own Teachers (Course.teacher_user_ids — set
      per-participant from the Participants list itself, by an Org Admin
      or by any existing member of teacher_user_ids), as_role "teacher".

    Returns (user, team_name, via, as_role) rows, via in
    {"direct", "team", "admin", "teacher"} (how they ended up listed),
    as_role in {"learner", "teacher"} (how they're labeled) — as_role is
    "teacher" only for a user in teacher_user_ids; every other row, Org
    Admins included, is "learner"."""
    rows = await db.execute(
        select(User, Team.name).outerjoin(Team, Team.id == User.team_id)
        .where(User.org_id == course.org_id)
    )
    assigned_teams = set(course.assigned_team_ids or [])
    out: list[tuple[User, str | None, str, str]] = []
    for user, team_name in rows.all():
        via_direct = user.id in (course.assigned_user_ids or [])
        # A user in several teams assigned to this course still gets
        # exactly ONE row here — this loop is already one iteration per
        # user, so checking "any of their teams" (rather than summing
        # per-team matches) is the dedup: being in 2 assigned teams is
        # just 2 reasons for the same single row, not 2 rows.
        via_team = any(t.id in assigned_teams for t in user.teams)
        is_admin = user.role in (RoleName.ORG_ADMIN, RoleName.SUPER_ADMIN)
        is_teacher = user.id in (course.teacher_user_ids or [])
        if not (via_direct or via_team or is_admin or is_teacher):
            continue
        via = "direct" if via_direct else "team" if via_team else ("teacher" if is_teacher else "admin")
        as_role = "teacher" if is_teacher else "learner"
        out.append((user, team_name, via, as_role))
    return out


async def list_enrolled(db: AsyncSession, course: Course, viewer: User) -> list[EnrolledLearnerOut]:
    """Resolves a course's team + individual assignment (plus every Org
    Admin and the course's own teacher — see _course_participants) into
    the actual list of enrolled participants, each with their own
    progress — the "who's actually enrolled" view a count badge can't
    answer. A Team Lead only sees their own team(s)' members (every team
    they manage, by default every team in the org); an Org Admin sees
    everyone."""
    overrides = await _due_overrides_map(db, course.id)
    suspended_ids = await _suspended_user_ids_now(db, course.id)
    team_ids = visible_team_ids(viewer)
    out: list[EnrolledLearnerOut] = []
    for user, team_name, via, as_role in await _course_participants(db, course):
        if team_ids is not None and not any(t.id in team_ids for t in user.teams):
            continue
        done = await progress_svc.completed_map(db, user.id)
        pct, _, _ = progress_svc.course_progress(course, done)
        due_at, overridden = _effective_due(course, overrides, user.id)
        group_names = [g.name for g in (course.groups or []) if user.id in (g.member_user_ids or [])]
        out.append(EnrolledLearnerOut(
            user_id=user.id, name=user.full_name, email=user.email, team_name=team_name,
            via=via, progress_pct=pct, completed=pct >= 100,
            due_at=due_at, due_overridden=overridden, group_names=group_names, as_role=as_role,
            suspended=user.id in suspended_ids,
        ))
    out.sort(key=lambda r: r.name.lower())
    return out


def can_manage_participant_roles(course: Course, user: User) -> bool:
    """Who may promote/demote a Teacher/Learner row on the Participants
    list: an Org/Super Admin, or any existing member of this course's
    own teacher_user_ids — not the broader courses.manage capability
    alone (same scope as course_rating_service.can_moderate, which this
    mirrors deliberately: whoever can moderate this course's reviews can
    also say who else teaches it)."""
    if user.role in (RoleName.ORG_ADMIN, RoleName.SUPER_ADMIN):
        return True
    return user.id in (course.teacher_user_ids or [])


async def set_participant_role(db: AsyncSession, course: Course, target_user_id: uuid.UUID, as_role: str) -> None:
    """Promotes/demotes one participant between "teacher" and "learner"
    on this course — i.e. adds/removes them from Course.teacher_user_ids.
    Doesn't touch assigned_user_ids/assigned_team_ids at all: a learner
    promoted to teacher stays enrolled the same way they always were,
    and demoting a teacher back to learner never un-assigns them from
    the course — this only changes the Teacher/Learner label (and
    everything that label gates: ratings moderation, rating eligibility,
    role-management itself)."""
    current = set(course.teacher_user_ids or [])
    if as_role == "teacher":
        current.add(target_user_id)
    else:
        current.discard(target_user_id)
    course.teacher_user_ids = list(current)
    await db.commit()


async def set_due_override(db: AsyncSession, course: Course, user_id: uuid.UUID, due_at: datetime | None) -> DueOverrideOut | None:
    """Sets (not adds to) this one learner's personal due date on this
    course — see CourseDueOverride's docstring. due_at=None deletes the
    row, reverting that learner back to the course's own closes_at (or
    no due date, if the course has none) — same "a cleared exception
    just goes away" convention as set_attempt_override."""
    existing = (await db.execute(
        select(CourseDueOverride).where(CourseDueOverride.course_id == course.id, CourseDueOverride.user_id == user_id)
    )).scalar_one_or_none()
    if due_at is None:
        if existing:
            await db.delete(existing)
            await db.commit()
        return None
    if existing:
        existing.due_at = due_at
    else:
        existing = CourseDueOverride(org_id=course.org_id, course_id=course.id, user_id=user_id, due_at=due_at)
        db.add(existing)
    await db.commit()
    return DueOverrideOut(course_id=course.id, user_id=user_id, due_at=due_at)


def _group_out(group: CourseGroup) -> CourseGroupOut:
    return CourseGroupOut(
        id=group.id, course_id=group.course_id, name=group.name,
        member_user_ids=group.member_user_ids or [], member_count=len(group.member_user_ids or []),
        due_at=group.due_at,
    )


async def list_course_groups(db: AsyncSession, course: Course) -> list[CourseGroupOut]:
    rows = await db.execute(select(CourseGroup).where(CourseGroup.course_id == course.id).order_by(CourseGroup.name))
    return [_group_out(g) for g in rows.scalars().all()]


async def create_course_group(db: AsyncSession, course: Course, body: CourseGroupIn) -> CourseGroupOut:
    await _validate_ids_belong_to_org(db, User, body.member_user_ids, course.org_id, "learner")
    group = CourseGroup(
        org_id=course.org_id, course_id=course.id, name=body.name.strip(),
        member_user_ids=list(dict.fromkeys(body.member_user_ids)), due_at=body.due_at,
    )
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return _group_out(group)


async def get_course_group_or_404(db: AsyncSession, course: Course, group_id: uuid.UUID) -> CourseGroup:
    group = (await db.execute(
        select(CourseGroup).where(CourseGroup.id == group_id, CourseGroup.course_id == course.id)
    )).scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")
    return group


async def update_course_group(db: AsyncSession, course: Course, group_id: uuid.UUID, body: CourseGroupUpdate) -> CourseGroupOut:
    group = await get_course_group_or_404(db, course, group_id)
    data = body.model_dump(exclude_unset=True)
    if "name" in data:
        group.name = data["name"].strip()
    if "member_user_ids" in data:
        ids = data["member_user_ids"] or []
        await _validate_ids_belong_to_org(db, User, ids, course.org_id, "learner")
        group.member_user_ids = list(dict.fromkeys(ids))
    if "due_at" in data:
        group.due_at = data["due_at"]  # explicit null clears it — see CourseGroupUpdate's docstring
    await db.commit()
    await db.refresh(group)
    return _group_out(group)


async def delete_course_group(db: AsyncSession, course: Course, group_id: uuid.UUID) -> None:
    group = await get_course_group_or_404(db, course, group_id)
    await db.delete(group)
    await db.commit()


# ---------- Org-wide Course Groups (Learning Management section) —
# everything above this stays course-scoped and untouched (the
# per-course "Groups" tab still only ever sees/creates groups already
# tied to that one course); these instead operate across every group in
# the org regardless of which course (if any) it's currently assigned
# to, backing the standalone Course Groups page. ----------

async def _group_admin_out(group: CourseGroup, course_title: str | None) -> CourseGroupAdminOut:
    base = _group_out(group)
    return CourseGroupAdminOut(**base.model_dump(), course_title=course_title)


async def list_all_course_groups(db: AsyncSession, org_id: uuid.UUID) -> list[CourseGroupAdminOut]:
    rows = (await db.execute(
        select(CourseGroup, Course.title)
        .outerjoin(Course, Course.id == CourseGroup.course_id)
        .where(CourseGroup.org_id == org_id)
        .order_by(CourseGroup.name)
    )).all()
    return [await _group_admin_out(g, title) for g, title in rows]


async def create_independent_course_group(db: AsyncSession, org_id: uuid.UUID, body: CourseGroupCreateIn) -> CourseGroupAdminOut:
    course_title: str | None = None
    if body.course_id is not None:
        course = await get_course_or_404(db, body.course_id, org_id)
        course_title = course.title
    await _validate_ids_belong_to_org(db, User, body.member_user_ids, org_id, "learner")
    group = CourseGroup(
        org_id=org_id, course_id=body.course_id, name=body.name.strip(),
        member_user_ids=list(dict.fromkeys(body.member_user_ids)), due_at=body.due_at,
    )
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return await _group_admin_out(group, course_title)


async def get_org_course_group_or_404(db: AsyncSession, org_id: uuid.UUID, group_id: uuid.UUID) -> CourseGroup:
    group = (await db.execute(
        select(CourseGroup).where(CourseGroup.id == group_id, CourseGroup.org_id == org_id)
    )).scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")
    return group


async def assign_course_group(db: AsyncSession, org_id: uuid.UUID, group_id: uuid.UUID, body: CourseGroupAssignIn) -> CourseGroupAdminOut:
    group = await get_org_course_group_or_404(db, org_id, group_id)
    course_title: str | None = None
    if body.course_id is not None:
        course = await get_course_or_404(db, body.course_id, org_id)
        course_title = course.title
    group.course_id = body.course_id
    await db.commit()
    await db.refresh(group)
    return await _group_admin_out(group, course_title)


async def delete_course_group_by_id(db: AsyncSession, org_id: uuid.UUID, group_id: uuid.UUID) -> None:
    group = await get_org_course_group_or_404(db, org_id, group_id)
    await db.delete(group)
    await db.commit()


async def list_calendar(db: AsyncSession, learner: User) -> list[CalendarItemOut]:
    """Every course assigned to this learner — team or direct — with
    their own effective due date, for the Calendar page's "what's due
    this week" view. Courses with no due date at all (no closes_at and
    no personal override) still appear, just without a date to sort
    into the week view by."""
    courses = (await db.execute(
        select(Course).where(Course.org_id == learner.org_id, Course.published == True)  # noqa: E712
    )).scalars().all()
    assigned = [
        c for c in courses
        if learner.id in (c.assigned_user_ids or [])
        or (learner.team_id is not None and learner.team_id in (c.assigned_team_ids or []))
    ]
    if not assigned:
        return []
    done = await progress_svc.completed_map(db, learner.id)
    now = datetime.now(timezone.utc)
    out: list[CalendarItemOut] = []
    for course in assigned:
        overrides = await _due_overrides_map(db, course.id)
        due_at, _ = _effective_due(course, overrides, learner.id)
        pct, _, _ = progress_svc.course_progress(course, done)
        completed = pct >= 100
        out.append(CalendarItemOut(
            course_id=course.id, title=course.title, opens_at=course.opens_at, due_at=due_at,
            progress_pct=pct, completed=completed,
            overdue=bool(due_at and due_at < now and not completed),
        ))
    out.sort(key=lambda r: (r.due_at is None, r.due_at or now))
    return out


async def list_module_progress(db: AsyncSession, course: Course, viewer: User) -> CourseModuleProgressOut:
    """The Moodle-style "who completed which module" matrix — same
    enrolled-learner resolution and Team Lead scoping as list_enrolled,
    just shaped as a row per learner with one cell per module instead of
    a single rolled-up progress_pct, so an admin can see exactly which
    modules a given learner has and hasn't cleared, not just their overall
    percentage."""
    modules = sorted(course.modules, key=lambda m: m.position)
    module_summaries = [
        ModuleSummaryOut(id=m.id, title=m.title, type=m.type.value, required=m.required) for m in modules
    ]

    team_ids = visible_team_ids(viewer)
    learners: list[LearnerModuleProgressOut] = []
    for user, team_name, _via, _as_role in await _course_participants(db, course):
        if team_ids is not None and not any(t.id in team_ids for t in user.teams):
            continue
        done = await progress_svc.completed_map(db, user.id)
        pct, _, _ = progress_svc.course_progress(course, done)
        cells = [
            ModuleProgressCellOut(module_id=m.id, completed=m.id in done, score=done[m.id].score if m.id in done else None)
            for m in modules
        ]
        learners.append(LearnerModuleProgressOut(
            user_id=user.id, name=user.full_name, email=user.email, team_name=team_name,
            course_completed=pct >= 100, cells=cells,
        ))
    learners.sort(key=lambda r: r.name.lower())
    return CourseModuleProgressOut(modules=module_summaries, learners=learners)


# A module actually counts toward the weighted course grade only when it
# can carry a real, graded percentage — QUIZ always; SCORM only when the
# admin explicitly required a grade (scorm_completion_graded). Every other
# type (WATCH, READ, MANUAL, or a SCORM module that doesn't require a
# grade) stays a pass/fail completion item, same convention
# learn_service.build_progress's skill-radar already follows (only a
# QUIZ's real score counts there; anything else done counts as full
# marks) — the gradebook just doesn't count those at all rather than
# forcing them to 100.
def _is_gradable(m: Module) -> bool:
    return m.type == ModuleType.QUIZ or (m.type == ModuleType.SCORM and m.scorm_completion_graded)


def _weighted_grade(gradable: list[Module], scores: dict[uuid.UUID, int]) -> tuple[int | None, int]:
    """(weighted_grade, graded_count) for ONE learner, given `scores` —
    this learner's own module_id -> best score map (see list_gradebook).
    weighted_grade is None when graded_count is 0 — nothing graded yet,
    not a 0%. A gradable module this learner has no attempt on yet is
    simply excluded from both the numerator and the weight total, so a
    learner mid-course is graded only on what's actually been marked so
    far, exactly like the live "running total" a gradebook normally shows
    before everything is in."""
    weighted_sum = 0
    weight_total = 0
    graded_count = 0
    for m in gradable:
        score = scores.get(m.id)
        if score is None:
            continue
        graded_count += 1
        weighted_sum += score * m.weight
        weight_total += m.weight
    grade = round(weighted_sum / weight_total) if weight_total else None
    return grade, graded_count


async def list_gradebook(db: AsyncSession, course: Course, viewer: User) -> GradebookOut:
    """The Moodle-style single weighted/aggregate course grade — same
    enrolled-learner resolution and Team Lead scoping as list_enrolled —
    plus the pass/fail cutoff (Course.pass_mark).

    Deliberately sourced from QuizAttempt (this learner's BEST score ever
    recorded on each gradable module), not ModuleProgress — a QUIZ or
    graded-SCORM module only gets a ModuleProgress row once it's actually
    PASSED (see learn_service.submit_quiz/complete_module), so a failing
    attempt would otherwise vanish from the grade entirely instead of
    counting against it. QuizAttempt gets a row for every submission,
    pass or fail, which is exactly what a grade needs to reflect."""
    gradable = [m for m in course.modules if m.published and _is_gradable(m)]
    module_summaries = [GradableModuleOut(id=m.id, title=m.title, weight=m.weight) for m in gradable]
    gradable_ids = [m.id for m in gradable]

    best_by_user: dict[uuid.UUID, dict[uuid.UUID, int]] = {}
    if gradable_ids:
        best_rows = await db.execute(
            select(QuizAttempt.user_id, QuizAttempt.module_id, func.max(QuizAttempt.score))
            .where(QuizAttempt.module_id.in_(gradable_ids), QuizAttempt.org_id == course.org_id)
            .group_by(QuizAttempt.user_id, QuizAttempt.module_id)
        )
        for user_id, module_id, best_score in best_rows.all():
            best_by_user.setdefault(user_id, {})[module_id] = best_score

    team_ids = visible_team_ids(viewer)
    learners: list[GradebookRowOut] = []
    for user, team_name, _via, _as_role in await _course_participants(db, course):
        if team_ids is not None and not any(t.id in team_ids for t in user.teams):
            continue
        grade, graded_count = _weighted_grade(gradable, best_by_user.get(user.id, {}))
        learners.append(GradebookRowOut(
            user_id=user.id, name=user.full_name, email=user.email, team_name=team_name,
            graded_count=graded_count, total_gradable=len(gradable), weighted_grade=grade,
            passed=None if grade is None else grade >= course.pass_mark,
        ))
    learners.sort(key=lambda r: r.name.lower())
    return GradebookOut(pass_mark=course.pass_mark, modules=module_summaries, learners=learners)


async def list_quiz_attempts(db: AsyncSession, course: Course, viewer: User) -> list[QuizAttemptOut]:
    """Every submission of every quiz module in this course, pass or fail,
    with exactly what each learner answered — the Moodle-style "quiz
    submissions" review for an Org Admin (everyone) or Team Lead (their
    own team only), newest first."""
    rows = await db.execute(
        select(QuizAttempt, User, Module.title)
        .join(User, User.id == QuizAttempt.user_id)
        .join(Module, Module.id == QuizAttempt.module_id)
        .where(Module.course_id == course.id, QuizAttempt.org_id == course.org_id)
        .order_by(QuizAttempt.created_at.desc())
    )
    team_ids = visible_team_ids(viewer)
    out: list[QuizAttemptOut] = []
    for attempt, user, module_title in rows.all():
        if team_ids is not None and not any(t.id in team_ids for t in user.teams):
            continue
        out.append(QuizAttemptOut(
            id=attempt.id, user_id=user.id, user_name=user.full_name, user_email=user.email,
            module_id=attempt.module_id, module_title=module_title,
            score=attempt.score, passed=attempt.passed,
            earned_points=attempt.earned_points, total_points=attempt.total_points,
            created_at=attempt.created_at,
            answers=attempt.answers_json or [],
        ))
    return out


async def list_attempt_overrides(db: AsyncSession, course: Course, viewer: User) -> list[AttemptOverrideOut]:
    """Every per-learner extra-attempts grant on this course's modules —
    same visibility rule as list_quiz_attempts (Team Lead sees only their
    own team). Only rows with extra_attempts > 0 are returned; a learner
    who was granted some and then had it reset to 0 just goes back to
    not appearing here, same as never having had an override."""
    rows = await db.execute(
        select(ModuleAttemptOverride, User)
        .join(Module, Module.id == ModuleAttemptOverride.module_id)
        .join(User, User.id == ModuleAttemptOverride.user_id)
        .where(Module.course_id == course.id, ModuleAttemptOverride.org_id == course.org_id, ModuleAttemptOverride.extra_attempts > 0)
    )
    team_ids = visible_team_ids(viewer)
    out = []
    for override, user in rows.all():
        if team_ids is not None and not any(t.id in team_ids for t in user.teams):
            continue
        out.append(AttemptOverrideOut(module_id=override.module_id, user_id=override.user_id, extra_attempts=override.extra_attempts))
    return out


async def set_attempt_override(db: AsyncSession, module: Module, user_id: uuid.UUID, extra_attempts: int, org_id: uuid.UUID) -> AttemptOverrideOut:
    """Sets (not adds to) this one learner's extra-attempts exception on
    this one module — see ModuleAttemptOverride's docstring. 0 just
    deletes the row (a zero-row has no meaning to keep around, and this
    keeps list_attempt_overrides' "only rows that matter" filter trivially
    correct instead of needing to also filter zeros there)."""
    existing = (await db.execute(
        select(ModuleAttemptOverride).where(ModuleAttemptOverride.module_id == module.id, ModuleAttemptOverride.user_id == user_id)
    )).scalar_one_or_none()
    if extra_attempts == 0:
        if existing:
            await db.delete(existing)
            await db.commit()
        return AttemptOverrideOut(module_id=module.id, user_id=user_id, extra_attempts=0)
    if existing:
        existing.extra_attempts = extra_attempts
    else:
        existing = ModuleAttemptOverride(org_id=org_id, module_id=module.id, user_id=user_id, extra_attempts=extra_attempts)
        db.add(existing)
    await db.commit()
    return AttemptOverrideOut(module_id=module.id, user_id=user_id, extra_attempts=extra_attempts)


# ---------- Enrolment methods (self-enrol / paid enrol) ----------
async def self_enrol_blocked_reason(db: AsyncSession, course: Course, user: User) -> str | None:
    """Why `user` can't self-enrol in `course` right now, or None if they
    can — doesn't check course.self_enrol_enabled itself (callers check
    that separately, since "not open at all" and "open but restricted"
    are different messages to show)."""
    if course.self_enrol_allowed_countries and (user.country not in course.self_enrol_allowed_countries):
        allowed = ", ".join(course.self_enrol_allowed_countries)
        return f"Self-enrolment on this course is limited to learners in: {allowed}"
    if course.self_enrol_required_course_id:
        required = (
            await db.execute(select(Course).where(Course.id == course.self_enrol_required_course_id))
        ).scalar_one_or_none()
        if required is not None:  # a deleted required course is treated as no restriction, same forward-compat
            done = await progress_svc.completed_map(db, user.id)
            pct, _, _ = progress_svc.course_progress(required, done)
            if pct < 100:
                return f'You need to complete "{required.title}" before you can self-enrol in this course.'
    return None


async def self_enrol(db: AsyncSession, course: Course, user: User) -> None:
    """The self-enrol action itself — adds `user` to Course.assigned_user_ids,
    same union-merge convention as assign_course, after re-checking every
    gate server-side (never trust a stale client read)."""
    if not course.self_enrol_enabled:
        raise HTTPException(status_code=400, detail="Self-enrolment isn't open for this course")
    if course.closes_at is not None and datetime.now(timezone.utc) > course.closes_at:
        raise HTTPException(status_code=400, detail="This course is closed")
    reason = await self_enrol_blocked_reason(db, course, user)
    if reason:
        raise HTTPException(status_code=403, detail=reason)
    if user.id in (course.assigned_user_ids or []):
        return  # already enrolled — no-op, not an error
    course.assigned_user_ids = list(set(course.assigned_user_ids or []) | {user.id})
    await db.commit()


async def list_enrolable_courses(db: AsyncSession, user: User) -> list[CatalogCourseOut]:
    """Published courses this learner isn't enrolled in yet (directly or
    via their team) but could be, through self or paid enrolment —
    backs GET /courses/catalog. A course with neither method on never
    shows up here; it only ever reaches a learner via manual assignment,
    which already puts it straight into list_my_courses."""
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(Course, Category.name.label("category_name"))
        .outerjoin(Category, Course.category_id == Category.id)
        .where(
            Course.org_id == user.org_id,
            Course.published == True,  # noqa: E712
            or_(Course.self_enrol_enabled == True, Course.paid_enrol_enabled == True),  # noqa: E712
            or_(Course.closes_at.is_(None), Course.closes_at > now),
            ~or_(*_assigned_to(user)),
        )
        .order_by(Course.title)
    )
    out = []
    for course, category_name in result.all():
        blocked = await self_enrol_blocked_reason(db, course, user) if course.self_enrol_enabled else None
        out.append(CatalogCourseOut(
            id=course.id, title=course.title, category_name=category_name, duration_label=course.duration_label,
            cover_image_url=storage_service.presigned_get_url(course.cover_image_key) if course.cover_image_key else None,
            self_enrol_enabled=course.self_enrol_enabled, self_enrol_blocked_reason=blocked,
            paid_enrol_enabled=course.paid_enrol_enabled, paid_enrol_price=course.paid_enrol_price,
        ))
    return out


async def activate_course_payment(db: AsyncSession, payment: CourseEnrolmentPayment) -> None:
    """Shared by /courses/{id}/enrol/verify and billing.py's
    /billing/webhook/razorpay (which checks this table too — see that
    function) — whichever hears about a successful payment first does
    this; the other finds status already PAID and no-ops. Mirrors
    billing.py's _activate_from_payment exactly, just enrolling the
    learner instead of activating an org.

    Writes the CourseCouponRedemption row right here, in the same
    commit as the PAID flip, if a coupon was locked into this payment at
    checkout — this (not checkout/order-creation time) is "the money is
    real" moment coupon_service's docstring describes, so an abandoned
    checkout never counts against the coupon's own usage limit."""
    course = (await db.execute(select(Course).where(Course.id == payment.course_id))).scalar_one()
    course.assigned_user_ids = list(set(course.assigned_user_ids or []) | {payment.user_id})
    payment.status = CourseEnrolmentPaymentStatus.PAID
    payment.paid_at = datetime.now(timezone.utc)
    if payment.coupon_id:
        db.add(coupon_service.record_course_coupon_redemption(
            payment.coupon_id, payment.course_id, payment.user_id, payment.id, payment.discount_amount,
        ))
    await db.commit()
