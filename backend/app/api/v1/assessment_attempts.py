import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.models.assessment_assignment import AssignmentTargetType
from app.models.assessment_attempt import AttemptStatus
from app.schemas.assessment_assignment import MyAssignmentOut
from app.schemas.assessment_attempt import (
    AttemptAutosaveIn, AttemptFileUploadOut, AttemptOut, AttemptSummaryOut, EligibilityOut, GradeAnswerIn,
)
from app.services import assessment_assignment_service, assessment_attempt_service, assessment_service, storage_service

router = APIRouter(prefix="/api/v1/assessment-attempts", tags=["assessments"])
# Eligibility-check + start/resume both address one *assignment*, not
# an attempt (an attempt doesn't exist yet the first time this is
# called) — same two-prefix split as assessments.py's own
# router/assignments_router.
assignment_attempts_router = APIRouter(prefix="/api/v1/assessment-assignments", tags=["assessments"])


def _to_out(assessment, attempt) -> AttemptOut:
    return AttemptOut(
        id=attempt.id, assessment_id=attempt.assessment_id, assignment_id=attempt.assignment_id,
        attempt_number=attempt.attempt_number, assessment_version=attempt.assessment_version,
        status=attempt.status, started_at=attempt.started_at, submitted_at=attempt.submitted_at,
        score_percent=attempt.score_percent, earned_points=attempt.earned_points, total_points=attempt.total_points,
        passed=attempt.passed,
        answers=[assessment_attempt_service.to_answer_out(assessment, attempt, a) for a in attempt.answers],
    )


def _require_owner_or_capability(attempt, current_user: User, capability: str) -> None:
    """For READING an attempt: a learner needs no capability at all to
    see their OWN attempt (a plain Learner role has none — see
    permission_service.BUILTIN_CAPABILITIES); an Org Admin/Team Lead/
    custom role reaching someone else's attempt (to review it) needs
    the matching capability instead."""
    if attempt.user_id == current_user.id:
        return
    from app.services.permission_service import has_capability
    if not has_capability(current_user, capability):
        raise HTTPException(status_code=403, detail="Not allowed to access this attempt")


def _require_owner(attempt, current_user: User) -> None:
    """For ACTING on an attempt (autosave/submit) — strictly the
    learner who's taking it, no admin-proxy path. Nothing in the doc's
    own flow has an admin filling in answers on a learner's behalf."""
    if attempt.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed to act on this attempt")


@assignment_attempts_router.get("/mine", response_model=list[MyAssignmentOut])
async def list_my_assignments(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Phase 5's 'My Assessments' + course-embedded Assessments tab —
    the one list a learner needs before they can even name an
    assignment id (every other learner-facing route below takes one as
    a path param). No capability gate — any authenticated user sees
    their own eligible assignments, same as /assessment-attempts/mine."""
    assignments = await assessment_assignment_service.list_eligible_assignments_for_user(db, current_user.org_id, current_user.id)
    out: list[MyAssignmentOut] = []
    for assignment in assignments:
        assessment = await assessment_service.get_assessment_or_404(db, assignment.assessment_id, current_user.org_id)
        latest = await assessment_attempt_service.get_latest_attempt_for_assignment(db, current_user.id, assignment.id)
        attempts_used = await assessment_attempt_service.attempts_used_count(db, current_user.id, assignment.id)
        out.append(MyAssignmentOut(
            assignment_id=assignment.id, assessment_id=assessment.id, assessment_name=assessment.name,
            total_marks=assessment_service.total_marks(assessment), passing_marks=assessment.passing_marks,
            duration_minutes=assessment.duration_minutes,
            availability_state=assessment_assignment_service.availability_state(assignment),
            start_at=assignment.start_at, due_at=assignment.due_at, end_at=assignment.end_at,
            max_attempts=assignment.max_attempts_override or assessment.max_attempts, attempts_used=attempts_used,
            my_latest_attempt_id=latest.id if latest else None,
            my_latest_attempt_status=latest.status.value if latest else None,
            course_ids=[t.target_id for t in assignment.targets if t.target_type == AssignmentTargetType.COURSE and t.target_id],
        ))
    return out


@assignment_attempts_router.get("/{assignment_id}/eligibility", response_model=EligibilityOut)
async def get_eligibility(assignment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assignment = await assessment_assignment_service.get_assignment_or_404(db, assignment_id, current_user.org_id)
    assessment = await assessment_service.get_assessment_or_404(db, assignment.assessment_id, current_user.org_id)
    return await assessment_attempt_service.check_eligibility(db, current_user.org_id, current_user, assessment, assignment)


@assignment_attempts_router.post("/{assignment_id}/attempts/start", response_model=AttemptOut)
async def start_or_resume_attempt(assignment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assignment = await assessment_assignment_service.get_assignment_or_404(db, assignment_id, current_user.org_id)
    assessment = await assessment_service.get_assessment_or_404(db, assignment.assessment_id, current_user.org_id)
    attempt = await assessment_attempt_service.start_or_resume_attempt(db, current_user.org_id, current_user, assessment, assignment)
    return _to_out(assessment, attempt)


@router.get("/mine", response_model=list[AttemptSummaryOut])
async def list_my_attempts(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    attempts = await assessment_attempt_service.list_attempts_for_user(db, current_user.org_id, current_user.id)
    return [
        AttemptSummaryOut(
            id=a.id, assessment_id=a.assessment_id, assessment_name=a.assessment.name, assignment_id=a.assignment_id,
            user_id=current_user.id, user_name=current_user.full_name,
            username=current_user.username, user_email=current_user.email,
            attempt_number=a.attempt_number, status=a.status, started_at=a.started_at,
            submitted_at=a.submitted_at, score_percent=a.score_percent, passed=a.passed,
        )
        for a in attempts
    ]


@router.get(
    "/by-assignment/{assignment_id}", response_model=list[AttemptSummaryOut],
    dependencies=[Depends(require_capability("assessments.view"))],
)
async def list_attempts_for_assignment(assignment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Admin 'Attempts & Submissions' screen, scoped to one assignment —
    independent reporting per the doc's own point 8. Also backs Phase
    5's Participant/Attempt reports, which is why each row now carries
    who took it (user_id/user_name) — Phase 4's own first pass at this
    screen didn't need that yet (attempt #N was enough for a quick
    glance), but a report literally named "Participant Report" can't
    omit the participant."""
    await assessment_assignment_service.get_assignment_or_404(db, assignment_id, current_user.org_id)  # 404s if not this org's
    attempts = await assessment_attempt_service.list_attempts_for_assignment(db, current_user.org_id, assignment_id)
    user_ids = {a.user_id for a in attempts}
    users_by_id: dict[uuid.UUID, User] = {}
    if user_ids:
        result = await db.execute(select(User).where(User.id.in_(user_ids)))
        users_by_id = {u.id: u for u in result.scalars().all()}
    return [
        AttemptSummaryOut(
            id=a.id, assessment_id=a.assessment_id, assessment_name=a.assessment.name, assignment_id=a.assignment_id,
            user_id=a.user_id, user_name=users_by_id[a.user_id].full_name if a.user_id in users_by_id else "—",
            username=users_by_id[a.user_id].username if a.user_id in users_by_id else None,
            user_email=users_by_id[a.user_id].email if a.user_id in users_by_id else None,
            attempt_number=a.attempt_number, status=a.status, started_at=a.started_at,
            submitted_at=a.submitted_at, score_percent=a.score_percent, passed=a.passed,
        )
        for a in attempts
    ]


@router.get("/{attempt_id}", response_model=AttemptOut)
async def get_attempt(attempt_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    attempt = await assessment_attempt_service.get_attempt_or_404(db, attempt_id, current_user.org_id)
    _require_owner_or_capability(attempt, current_user, "assessments.view")
    assessment = await assessment_service.get_assessment_or_404(db, attempt.assessment_id, current_user.org_id)
    return _to_out(assessment, attempt)


@router.patch("/{attempt_id}/autosave", response_model=AttemptOut)
async def autosave_attempt(
    attempt_id: uuid.UUID, body: AttemptAutosaveIn,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    attempt = await assessment_attempt_service.get_attempt_or_404(db, attempt_id, current_user.org_id)
    _require_owner(attempt, current_user)
    assessment = await assessment_service.get_assessment_or_404(db, attempt.assessment_id, current_user.org_id)
    assignment = attempt.assignment
    attempt = await assessment_attempt_service.autosave(db, assessment, assignment, attempt, body.answers)
    return _to_out(assessment, attempt)


@router.post("/{attempt_id}/answers/{question_id}/upload", response_model=AttemptFileUploadOut, status_code=201)
async def upload_attempt_answer_file(
    attempt_id: uuid.UUID, question_id: uuid.UUID, file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    """The learner's own upload for a FILE_UPLOAD question — mirrors
    question_banks.py's /images upload (same store_file + content-
    addressed dedup underneath), scoped to this one attempt+question
    slot so re-uploading (the learner picks a different file before
    submitting) replaces it in place rather than orphaning the old one.
    Returns a file_key the caller then puts straight into its next
    autosave/submit payload — this endpoint itself never touches the
    AssessmentAttemptAnswer row."""
    attempt = await assessment_attempt_service.get_attempt_or_404(db, attempt_id, current_user.org_id)
    _require_owner(attempt, current_user)
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise HTTPException(status_code=400, detail="This attempt is no longer in progress")
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    storage_service.validate_attempt_answer_upload(file, size)
    record = await storage_service.store_file(
        db, file, org_id=current_user.org_id, component="assessment_attempt_answer", filearea="file",
        itemid=question_id, filepath=str(attempt_id), user=current_user,
    )
    # store_file only flushes — see question_banks.py's own upload_question_image
    # for why the caller must commit.
    await db.commit()
    key = storage_service.file_key(record)
    name = file.filename or "file"
    return AttemptFileUploadOut(
        file_key=key, file_name=name,
        file_url=storage_service.presigned_get_url(key, content_type=record.mimetype, filename=name),
        file_download_url=storage_service.presigned_get_url(key, force_download=True, content_type=record.mimetype, filename=name),
    )


@router.post("/{attempt_id}/submit", response_model=AttemptOut)
async def submit_attempt(attempt_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    attempt = await assessment_attempt_service.get_attempt_or_404(db, attempt_id, current_user.org_id)
    _require_owner(attempt, current_user)
    assessment = await assessment_service.get_assessment_or_404(db, attempt.assessment_id, current_user.org_id)
    attempt = await assessment_attempt_service.submit_attempt(db, assessment, attempt.assignment, attempt)
    return _to_out(assessment, attempt)


@router.post(
    "/{attempt_id}/grade", response_model=AttemptOut,
    dependencies=[Depends(require_capability("assessments.grade"))],
)
async def grade_attempt(
    attempt_id: uuid.UUID, grades: list[GradeAnswerIn],
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    attempt = await assessment_attempt_service.get_attempt_or_404(db, attempt_id, current_user.org_id)
    assessment = await assessment_service.get_assessment_or_404(db, attempt.assessment_id, current_user.org_id)
    attempt = await assessment_attempt_service.grade_pending_answers(db, assessment, attempt, grades)
    return _to_out(assessment, attempt)
