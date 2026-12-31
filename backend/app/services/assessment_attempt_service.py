import logging
import random
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assessment import Assessment
from app.models.assessment_assignment import AssessmentAssignment, AssignmentStatus
from app.models.assessment_attempt import AssessmentAttempt, AssessmentAttemptAnswer, AttemptStatus
from app.models.module import QuestionType
from app.models.user import User
from app.schemas.assessment_attempt import AttemptAnswerIn, AttemptAnswerOut, EligibilityOut, GradeAnswerIn
from app.services import assessment_assignment_service, certificate_service, storage_service

logger = logging.getLogger(__name__)

# No scheduler in this codebase yet (see AssessmentAttempt's own
# docstring) — this is a sensible fixed default rather than a
# per-assessment setting, matching the doc's own "configured inactivity
# period" wording loosely rather than exposing yet another admin knob
# for Phase 3's first pass.
ABANDON_INACTIVITY = timedelta(hours=48)

_FINALIZED_STATUSES = {
    AttemptStatus.PASSED, AttemptStatus.FAILED, AttemptStatus.PENDING_EVALUATION,
    AttemptStatus.ABANDONED, AttemptStatus.EXPIRED,
}


def _short_answer_correct(picked: str | None, accepted: list[str]) -> bool:
    """Same case-insensitive matching rule as the existing module-quiz
    grader (learn_service._short_answer_correct) — kept as its own
    one-line copy rather than importing that (module-private) helper
    across services, so Phase 3 doesn't depend on learn_service's
    internals staying the same shape."""
    picked = (picked or "").strip().lower()
    return bool(picked) and any(picked == (a or "").strip().lower() for a in accepted)


async def attempts_used_count(db: AsyncSession, user_id: uuid.UUID, assignment_id: uuid.UUID) -> int:
    result = await db.execute(
        select(func.count(AssessmentAttempt.id)).where(
            AssessmentAttempt.user_id == user_id,
            AssessmentAttempt.assignment_id == assignment_id,
            AssessmentAttempt.status.in_(_FINALIZED_STATUSES),
        )
    )
    return result.scalar_one()


async def check_eligibility(
    db: AsyncSession, org_id: uuid.UUID, user: User, assessment: Assessment, assignment: AssessmentAssignment,
) -> EligibilityOut:
    """The doc's own 'Assignment Eligibility Check → Date & Time Check →
    Attempt Limit Check' sequence, answered in one call before the
    learner ever reaches the Instructions screen."""
    max_attempts = assignment.max_attempts_override or assessment.max_attempts
    attempts_used = await attempts_used_count(db, user.id, assignment.id)
    remaining = max(0, max_attempts - attempts_used)

    def _result(eligible: bool, reason: str | None) -> EligibilityOut:
        return EligibilityOut(eligible=eligible, reason=reason, attempts_used=attempts_used, max_attempts=max_attempts, attempts_remaining=remaining)

    if assignment.status != AssignmentStatus.PUBLISHED:
        return _result(False, "This assessment isn't available yet.")

    state = assessment_assignment_service.availability_state(assignment)
    if state == "scheduled":
        return _result(False, f"Opens on {assignment.start_at:%d %b %Y, %H:%M}." if assignment.start_at else "Not open yet.")
    if state == "closed":
        return _result(False, "This assessment's window has closed.")

    eligible_ids = await assessment_assignment_service.resolve_eligible_user_ids(db, org_id, assignment)
    if user.id not in eligible_ids:
        return _result(False, "You're not assigned to this assessment.")

    if remaining <= 0:
        return _result(False, "You've used all your attempts for this assessment.")

    return _result(True, None)


async def _get_in_progress_attempt(db: AsyncSession, user_id: uuid.UUID, assignment_id: uuid.UUID) -> AssessmentAttempt | None:
    result = await db.execute(
        select(AssessmentAttempt).where(
            AssessmentAttempt.user_id == user_id, AssessmentAttempt.assignment_id == assignment_id,
            AssessmentAttempt.status == AttemptStatus.IN_PROGRESS,
        )
    )
    return result.scalar_one_or_none()


async def _recompute_status(db: AsyncSession, assessment: Assessment, assignment: AssessmentAssignment, attempt: AssessmentAttempt) -> AssessmentAttempt:
    """Lazily closes out a stale IN_PROGRESS attempt — see
    AssessmentAttempt's own docstring on why this is lazy (called on
    every read/autosave/resume) rather than a scheduled job."""
    if attempt.status != AttemptStatus.IN_PROGRESS:
        return attempt
    now = datetime.now(timezone.utc)

    if assignment.end_at and now > assignment.end_at and not assignment.late_submission_allowed:
        attempt.status = AttemptStatus.EXPIRED
        attempt.submitted_at = now
        await db.commit()
        await db.refresh(attempt)
        return attempt

    if assessment.duration_minutes:
        deadline = attempt.started_at + timedelta(minutes=assessment.duration_minutes)
        if now > deadline:
            # Time's up — auto-submit whatever's there, same evaluation
            # path the learner's own Submit click takes (not Expired —
            # that's reserved for the ASSIGNMENT's own window closing,
            # a lost opportunity rather than a controlled grading event).
            return await submit_attempt(db, assessment, assignment, attempt)

    if now - attempt.last_activity_at > ABANDON_INACTIVITY:
        attempt.status = AttemptStatus.ABANDONED
        await db.commit()
        await db.refresh(attempt)
        return attempt

    return attempt


async def start_or_resume_attempt(
    db: AsyncSession, org_id: uuid.UUID, user: User, assessment: Assessment, assignment: AssessmentAssignment,
) -> AssessmentAttempt:
    """Doc point 5/6: resume functionality — reopening the assessment
    mid-attempt continues it rather than starting a fresh one."""
    existing = await _get_in_progress_attempt(db, user.id, assignment.id)
    if existing is not None:
        existing = await _recompute_status(db, assessment, assignment, existing)
        if existing.status == AttemptStatus.IN_PROGRESS:
            return existing
        # else: it was just finalized above (abandoned/expired/auto-
        # submitted on timeout) — fall through to a fresh eligibility
        # check for a new attempt.

    eligibility = await check_eligibility(db, org_id, user, assessment, assignment)
    if not eligibility.eligible:
        raise HTTPException(status_code=400, detail=eligibility.reason)

    attempt_number = await attempts_used_count(db, user.id, assignment.id) + 1
    questions = list(assessment.questions)
    if assessment.shuffle_questions:
        questions = questions[:]
        random.shuffle(questions)

    attempt = AssessmentAttempt(
        org_id=org_id, user_id=user.id, assessment_id=assessment.id, assignment_id=assignment.id,
        attempt_number=attempt_number, assessment_version=assessment.version,
        answers=[
            AssessmentAttemptAnswer(
                question_id=q.id, position=i, question_type=q.type, question_text=q.text,
                question_image_key=q.image_key, options_json=q.options_json, correct_option_id=q.correct_option_id,
                accepted_answers=q.accepted_answers, points=q.points,
                negative_marks=(q.negative_marks if q.negative_marks is not None else assessment.negative_marks_per_wrong),
                needs_manual_review=(q.type == QuestionType.FILE_UPLOAD),
            )
            for i, q in enumerate(questions)
        ],
    )
    db.add(attempt)
    await db.commit()
    await db.refresh(attempt, attribute_names=["answers"])
    return attempt


async def autosave(
    db: AsyncSession, assessment: Assessment, assignment: AssessmentAssignment, attempt: AssessmentAttempt, answers_in: list[AttemptAnswerIn],
) -> AssessmentAttempt:
    attempt = await _recompute_status(db, assessment, assignment, attempt)
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise HTTPException(status_code=400, detail=f"This attempt is no longer in progress ({attempt.status.value}).")

    by_question = {a.question_id: a for a in attempt.answers}
    now = datetime.now(timezone.utc)
    for ans_in in answers_in:
        row = by_question.get(ans_in.question_id)
        if row is None:
            continue  # an unknown question_id in the payload is ignored, not a hard error — autosave must never fail the whole batch over one bad id
        row.selected_option_id = ans_in.selected_option_id
        row.text_answer = ans_in.text_answer
        row.file_key = ans_in.file_key
        row.file_name = ans_in.file_name
        row.file_mimetype = ans_in.file_mimetype
        row.answered_at = now
    attempt.last_activity_at = now
    await db.commit()
    await db.refresh(attempt, attribute_names=["answers"])
    return attempt


async def _on_attempt_finalized(db: AsyncSession, assessment: Assessment, attempt: AssessmentAttempt) -> None:
    """Called once an attempt's final PASSED/FAILED outcome is known
    (right after auto-evaluation, or once grade_pending_answers clears
    the last manual review) — issues a certificate on a pass,
    best-effort, same 'never block the learner's recorded result'
    philosophy as issue_certificate's own retry logic. Skill crediting
    needs no code here at all: see Assessment.skill_ids' own docstring
    — a skill-radar-style view reads AssessmentAttempt.passed +
    Assessment.skill_ids at query time (same convention admin_reports_
    service.skill_achievement_report and learn_service.build_progress
    already use for module completion), nothing is written at submit
    time. Surfacing assessment-earned skills in those two existing
    views is a follow-up for whichever phase touches Reports/Recognition
    next — not done in this commit."""
    if attempt.passed and assessment.cert_template_id:
        try:
            await certificate_service.issue_certificate_for_assessment(
                db, assessment.org_id, attempt.user_id, assessment.id, assessment.cert_template_id,
            )
        except Exception:
            logger.exception("Certificate issuance failed for assessment attempt %s — result was still recorded", attempt.id)


async def submit_attempt(db: AsyncSession, assessment: Assessment, assignment: AssessmentAssignment, attempt: AssessmentAttempt) -> AssessmentAttempt:
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise HTTPException(status_code=400, detail=f"This attempt is already {attempt.status.value}.")

    earned = 0
    total = 0
    any_manual_pending = False

    for ans in attempt.answers:
        total += ans.points
        if ans.question_type == QuestionType.FILE_UPLOAD:
            ans.needs_manual_review = True
            any_manual_pending = True
            continue  # is_correct/awarded_points stay null until a human grades it

        if ans.question_type in (QuestionType.MCQ, QuestionType.TRUE_FALSE):
            correct = ans.selected_option_id is not None and ans.selected_option_id == ans.correct_option_id
        else:  # SHORT_ANSWER
            correct = _short_answer_correct(ans.text_answer, ans.accepted_answers)

        ans.is_correct = correct
        if correct:
            ans.awarded_points = ans.points
            earned += ans.points
        else:
            penalty = ans.negative_marks if assessment.negative_marking else 0
            ans.awarded_points = -penalty
            earned -= penalty

    attempt.submitted_at = datetime.now(timezone.utc)
    attempt.earned_points = earned
    attempt.total_points = total
    attempt.score_percent = round(100 * earned / total) if total else 0

    if any_manual_pending:
        attempt.status = AttemptStatus.PENDING_EVALUATION
        attempt.passed = None
    else:
        attempt.passed = earned >= assessment.passing_marks
        attempt.status = AttemptStatus.PASSED if attempt.passed else AttemptStatus.FAILED
        await _on_attempt_finalized(db, assessment, attempt)

    await db.commit()
    await db.refresh(attempt)
    return attempt


async def grade_pending_answers(
    db: AsyncSession, assessment: Assessment, attempt: AssessmentAttempt, grades: list[GradeAnswerIn],
) -> AssessmentAttempt:
    """Admin grading a Pending Evaluation attempt's FILE_UPLOAD answers
    — doc's own 'Pending Evaluation' row. Finalizes to Passed/Failed
    only once every needs_manual_review answer has been graded; a
    partially-graded attempt stays Pending Evaluation."""
    if attempt.status != AttemptStatus.PENDING_EVALUATION:
        raise HTTPException(status_code=400, detail="This attempt isn't awaiting manual evaluation.")

    by_id = {a.id: a for a in attempt.answers}
    for g in grades:
        ans = by_id.get(g.answer_id)
        if ans is None:
            raise HTTPException(status_code=404, detail=f"Answer {g.answer_id} not found on this attempt")
        ans.is_correct = g.is_correct
        ans.awarded_points = g.awarded_points
        ans.needs_manual_review = False

    if any(a.needs_manual_review for a in attempt.answers):
        await db.commit()
        await db.refresh(attempt)
        return attempt  # still waiting on the rest

    earned = sum(a.awarded_points or 0 for a in attempt.answers)
    attempt.earned_points = earned
    attempt.score_percent = round(100 * earned / attempt.total_points) if attempt.total_points else 0
    attempt.passed = earned >= assessment.passing_marks
    attempt.status = AttemptStatus.PASSED if attempt.passed else AttemptStatus.FAILED
    await _on_attempt_finalized(db, assessment, attempt)

    await db.commit()
    await db.refresh(attempt)
    return attempt


def to_answer_out(assessment: Assessment, attempt: AssessmentAttempt, answer: AssessmentAttemptAnswer) -> AttemptAnswerOut:
    """Hides the answer key (correct_option_id/accepted_answers) unless
    the assessment allows review AND the attempt is no longer
    IN_PROGRESS — never leak it mid-attempt."""
    reviewable = assessment.allow_answer_review and attempt.status != AttemptStatus.IN_PROGRESS
    return AttemptAnswerOut(
        id=answer.id, question_id=answer.question_id, position=answer.position,
        question_type=answer.question_type.value, question_text=answer.question_text,
        question_image_key=answer.question_image_key, options=answer.options_json, points=answer.points,
        selected_option_id=answer.selected_option_id, text_answer=answer.text_answer, file_key=answer.file_key,
        file_name=answer.file_name, file_mimetype=answer.file_mimetype,
        file_url=storage_service.presigned_get_url(
            answer.file_key, content_type=answer.file_mimetype, filename=answer.file_name,
        ) if answer.file_key else None,
        file_download_url=storage_service.presigned_get_url(
            answer.file_key, force_download=True, content_type=answer.file_mimetype, filename=answer.file_name,
        ) if answer.file_key else None,
        is_correct=answer.is_correct, awarded_points=answer.awarded_points, needs_manual_review=answer.needs_manual_review,
        correct_option_id=answer.correct_option_id if reviewable else None,
        accepted_answers=answer.accepted_answers if reviewable else None,
    )


async def get_attempt_or_404(db: AsyncSession, attempt_id: uuid.UUID, org_id: uuid.UUID) -> AssessmentAttempt:
    result = await db.execute(select(AssessmentAttempt).where(AssessmentAttempt.id == attempt_id, AssessmentAttempt.org_id == org_id))
    attempt = result.scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return attempt


async def list_attempts_for_assignment(db: AsyncSession, org_id: uuid.UUID, assignment_id: uuid.UUID) -> list[AssessmentAttempt]:
    """Backs the doc's own 'Attempts & Submissions' admin screen, scoped
    to one assignment (same independent-per-assignment reporting rule
    as everywhere else in this feature)."""
    result = await db.execute(
        select(AssessmentAttempt)
        .where(AssessmentAttempt.assignment_id == assignment_id, AssessmentAttempt.org_id == org_id)
        .order_by(AssessmentAttempt.started_at.desc())
    )
    return list(result.scalars().all())


async def list_attempts_for_user(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> list[AssessmentAttempt]:
    """Backs 'My Assessments' — every attempt this learner has ever
    made, across every assignment/assessment."""
    result = await db.execute(
        select(AssessmentAttempt)
        .where(AssessmentAttempt.user_id == user_id, AssessmentAttempt.org_id == org_id)
        .order_by(AssessmentAttempt.started_at.desc())
    )
    return list(result.scalars().all())


async def get_latest_attempt_for_assignment(db: AsyncSession, user_id: uuid.UUID, assignment_id: uuid.UUID) -> AssessmentAttempt | None:
    """One row per (user, assignment) for the 'My Assessments'/
    course-embedded listing — Phase 5's own need, not Phase 3's: that
    screen has to show "you're In Progress / Passed / Failed" per
    assignment without the learner picking an attempt number first.
    Picks the most recent by started_at (not status-recompute-aware —
    the caller already gets an assignment-level availability_state
    separately; this is just "what happened last time")."""
    result = await db.execute(
        select(AssessmentAttempt)
        .where(AssessmentAttempt.user_id == user_id, AssessmentAttempt.assignment_id == assignment_id)
        .order_by(AssessmentAttempt.started_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()
