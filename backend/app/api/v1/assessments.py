import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability
from app.core.database import get_db
from app.models.user import User
from app.schemas.assessment import (
    AssessmentCreate, AssessmentOut, AssessmentQuestionOut, AssessmentSummaryOut, AssessmentUpdate,
)
from app.services import assessment_service

router = APIRouter(prefix="/api/v1/assessments", tags=["assessments"])


def _to_out(assessment) -> AssessmentOut:
    return AssessmentOut(
        id=assessment.id, name=assessment.name, description=assessment.description,
        instructions=assessment.instructions, category_id=assessment.category_id,
        status=assessment.status, version=assessment.version, passing_marks=assessment.passing_marks,
        duration_minutes=assessment.duration_minutes, max_attempts=assessment.max_attempts,
        negative_marking=assessment.negative_marking, negative_marks_per_wrong=assessment.negative_marks_per_wrong,
        shuffle_questions=assessment.shuffle_questions, result_visibility=assessment.result_visibility,
        allow_answer_review=assessment.allow_answer_review, multi_attempt_rule=assessment.multi_attempt_rule,
        skill_ids=assessment.skill_ids, cert_template_id=assessment.cert_template_id,
        total_marks=assessment_service.total_marks(assessment),
        questions=[AssessmentQuestionOut(
            id=q.id, position=q.position, type=q.type, text=q.text, image_key=q.image_key,
            options=q.options_json, correct_option_id=q.correct_option_id,
            accepted_answers=q.accepted_answers, points=q.points, negative_marks=q.negative_marks,
        ) for q in assessment.questions],
    )


@router.get("", response_model=list[AssessmentSummaryOut], dependencies=[Depends(require_capability("assessments.view"))])
async def list_assessments(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = await assessment_service.list_assessments(db, current_user.org_id)
    return [
        AssessmentSummaryOut(
            id=a.id, name=a.name, status=a.status, version=a.version, passing_marks=a.passing_marks,
            total_marks=marks, question_count=len(a.questions), category_id=a.category_id,
        )
        for a, marks in rows
    ]


@router.get("/{assessment_id}", response_model=AssessmentOut, dependencies=[Depends(require_capability("assessments.view"))])
async def get_assessment(assessment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    return _to_out(assessment)


@router.post("", response_model=AssessmentOut, dependencies=[Depends(require_capability("assessments.manage"))])
async def create_assessment(body: AssessmentCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assessment = await assessment_service.create_assessment(db, current_user.org_id, current_user.id, body)
    return _to_out(assessment)


@router.put("/{assessment_id}", response_model=AssessmentOut, dependencies=[Depends(require_capability("assessments.manage"))])
async def update_assessment(
    assessment_id: uuid.UUID, body: AssessmentUpdate,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    assessment = await assessment_service.update_assessment(db, assessment, body)
    return _to_out(assessment)


@router.post("/{assessment_id}/publish", response_model=AssessmentOut, dependencies=[Depends(require_capability("assessments.manage"))])
async def publish_assessment(assessment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    assessment = await assessment_service.publish_assessment(db, assessment)
    return _to_out(assessment)


@router.post("/{assessment_id}/archive", response_model=AssessmentOut, dependencies=[Depends(require_capability("assessments.manage"))])
async def archive_assessment(assessment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    assessment = await assessment_service.archive_assessment(db, assessment)
    return _to_out(assessment)


@router.delete("/{assessment_id}", status_code=204, dependencies=[Depends(require_capability("assessments.manage"))])
async def delete_assessment(assessment_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    await assessment_service.delete_assessment(db, assessment)


@router.post(
    "/{assessment_id}/import-from-bank", response_model=AssessmentOut,
    dependencies=[Depends(require_capability("assessments.manage"))],
)
async def import_questions_from_bank(
    assessment_id: uuid.UUID, bank_question_ids: list[uuid.UUID],
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    assessment = await assessment_service.get_assessment_or_404(db, assessment_id, current_user.org_id)
    assessment = await assessment_service.import_questions_from_bank(db, assessment, current_user.org_id, bank_question_ids)
    return _to_out(assessment)
