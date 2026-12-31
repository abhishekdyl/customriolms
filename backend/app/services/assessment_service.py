import uuid

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assessment import Assessment, AssessmentQuestion, AssessmentStatus
from app.models.question_bank import BankQuestion, QuestionBank
from app.schemas.assessment import AssessmentCreate, AssessmentQuestionIn, AssessmentUpdate


def _question_fields(q: AssessmentQuestionIn, position: int) -> dict:
    return dict(
        position=position, type=q.type, text=q.text, image_key=q.image_key,
        options_json=[o.model_dump() for o in q.options],
        correct_option_id=q.correct_option_id, accepted_answers=q.accepted_answers,
        points=q.points, negative_marks=q.negative_marks,
    )


def total_marks(assessment: Assessment) -> int:
    return sum(q.points for q in assessment.questions)


async def list_assessments(db: AsyncSession, org_id: uuid.UUID) -> list[tuple[Assessment, int]]:
    """Returns (assessment, total_marks) pairs — question_count is read
    straight off len(assessment.questions) by the caller since the
    relationship is already eager-loaded (lazy="selectin")."""
    result = await db.execute(
        select(Assessment).where(Assessment.org_id == org_id).order_by(Assessment.name)
    )
    assessments = list(result.scalars().all())
    return [(a, total_marks(a)) for a in assessments]


async def get_assessment_or_404(db: AsyncSession, assessment_id: uuid.UUID, org_id: uuid.UUID) -> Assessment:
    result = await db.execute(
        select(Assessment).where(Assessment.id == assessment_id, Assessment.org_id == org_id)
    )
    assessment = result.scalar_one_or_none()
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    return assessment


async def create_assessment(db: AsyncSession, org_id: uuid.UUID, created_by: uuid.UUID, body: AssessmentCreate) -> Assessment:
    assessment = Assessment(
        org_id=org_id, created_by=created_by,
        name=body.name, description=body.description, instructions=body.instructions,
        category_id=body.category_id, skill_ids=body.skill_ids, cert_template_id=body.cert_template_id,
        passing_marks=body.passing_marks, duration_minutes=body.duration_minutes, max_attempts=body.max_attempts,
        negative_marking=body.negative_marking, negative_marks_per_wrong=body.negative_marks_per_wrong,
        shuffle_questions=body.shuffle_questions, result_visibility=body.result_visibility,
        allow_answer_review=body.allow_answer_review, multi_attempt_rule=body.multi_attempt_rule,
        questions=[AssessmentQuestion(**_question_fields(q, i)) for i, q in enumerate(body.questions)],
    )
    db.add(assessment)
    await db.commit()
    await db.refresh(assessment, attribute_names=["questions"])
    return assessment


async def update_assessment(db: AsyncSession, assessment: Assessment, body: AssessmentUpdate) -> Assessment:
    """Full replace, same convention as course_service.update_module — the
    builder UI always has the whole assessment loaded. If this assessment
    was already PUBLISHED (i.e. at least one learner may already have
    started an attempt against it, once Phase 3 exists), bump `version`
    so admin-facing reports can tell which attempts graded against which
    set of questions/marks — see Assessment.version's own docstring for
    why that's enough on its own, with no separate snapshot table."""
    if assessment.status == AssessmentStatus.PUBLISHED:
        assessment.version += 1

    assessment.name = body.name
    assessment.description = body.description
    assessment.instructions = body.instructions
    assessment.category_id = body.category_id
    assessment.skill_ids = body.skill_ids
    assessment.cert_template_id = body.cert_template_id
    assessment.passing_marks = body.passing_marks
    assessment.duration_minutes = body.duration_minutes
    assessment.max_attempts = body.max_attempts
    assessment.negative_marking = body.negative_marking
    assessment.negative_marks_per_wrong = body.negative_marks_per_wrong
    assessment.shuffle_questions = body.shuffle_questions
    assessment.result_visibility = body.result_visibility
    assessment.allow_answer_review = body.allow_answer_review
    assessment.multi_attempt_rule = body.multi_attempt_rule

    # Full replace of the question list — same explicit delete-then-add
    # approach as course_service.update_module takes for
    # ModuleQuizQuestion, rather than diffing old vs. new by id (the
    # builder UI always sends the complete list back on save).
    for q in list(assessment.questions):
        await db.delete(q)
    for i, q in enumerate(body.questions):
        db.add(AssessmentQuestion(assessment_id=assessment.id, **_question_fields(q, i)))

    await db.commit()
    await db.refresh(assessment, attribute_names=["questions"])
    return assessment


async def publish_assessment(db: AsyncSession, assessment: Assessment) -> Assessment:
    if not assessment.questions:
        raise HTTPException(status_code=400, detail="Add at least one question before publishing")
    assessment.status = AssessmentStatus.PUBLISHED
    await db.commit()
    await db.refresh(assessment)
    return assessment


async def archive_assessment(db: AsyncSession, assessment: Assessment) -> Assessment:
    assessment.status = AssessmentStatus.ARCHIVED
    await db.commit()
    await db.refresh(assessment)
    return assessment


async def delete_assessment(db: AsyncSession, assessment: Assessment) -> None:
    await db.delete(assessment)  # cascades to its questions
    await db.commit()


async def import_questions_from_bank(
    db: AsyncSession, assessment: Assessment, org_id: uuid.UUID, bank_question_ids: list[uuid.UUID],
) -> Assessment:
    """Copies selected Question Bank questions into this assessment's own
    rows — a copy, not a live reference, same reasoning as
    question_bank_service.import_into_module's own docstring: editing a
    bank question later must never silently change an assessment a
    learner has already attempted (or is about to)."""
    result = await db.execute(
        select(BankQuestion)
        .join(QuestionBank, QuestionBank.id == BankQuestion.bank_id)
        .where(BankQuestion.id.in_(bank_question_ids), QuestionBank.org_id == org_id)
    )
    bank_questions = {q.id: q for q in result.scalars().all()}
    missing = set(bank_question_ids) - set(bank_questions.keys())
    if missing:
        raise HTTPException(status_code=404, detail=f"Question bank question(s) not found: {missing}")

    start_position = len(assessment.questions)
    for i, bq_id in enumerate(bank_question_ids):
        bq = bank_questions[bq_id]
        assessment.questions.append(AssessmentQuestion(
            position=start_position + i, type=bq.type, text=bq.text, image_key=bq.image_key,
            options_json=bq.options_json, correct_option_id=bq.correct_option_id,
            accepted_answers=bq.accepted_answers, points=1, negative_marks=None,
        ))
    await db.commit()
    await db.refresh(assessment, attribute_names=["questions"])
    return assessment
