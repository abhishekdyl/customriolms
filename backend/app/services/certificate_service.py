import logging
import secrets
import uuid

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assessment import Assessment
from app.models.certificate import Certificate, CertTemplate
from app.models.course import Course
from app.models.user import User
from app.services import whatsapp_service

logger = logging.getLogger(__name__)

# SQL equivalent of User.full_name — lastname is never null (defaults to
# ""), so plain concat would leave a trailing space for a single-word name.
_FULL_NAME = func.trim(func.concat(User.firstname, " ", User.lastname))

DEFAULT_TEMPLATE_FIELDS = {
    "learnerName": True, "courseTitle": True, "date": True,
    "duration": True, "issuerName": True, "verificationCode": True, "qrCode": True,
}
DEFAULT_FIELD_POSITIONS = {
    "learnerName": {"x": 50, "y": 40}, "courseTitle": {"x": 50, "y": 58},
    "date": {"x": 30, "y": 78}, "duration": {"x": 50, "y": 78},
    "issuerName": {"x": 70, "y": 78}, "verificationCode": {"x": 50, "y": 92},
    "qrCode": {"x": 88, "y": 88},
}


async def get_template_or_404(db: AsyncSession, template_id: uuid.UUID, org_id: uuid.UUID) -> CertTemplate:
    result = await db.execute(select(CertTemplate).where(CertTemplate.id == template_id, CertTemplate.org_id == org_id))
    template = result.scalar_one_or_none()
    if template is None:
        raise HTTPException(status_code=404, detail="Certificate template not found")
    return template


async def ensure_org_has_a_template(db: AsyncSession, org_id: uuid.UUID) -> CertTemplate:
    """Every org needs at least one template to issue against — called on first
    certificate issuance if none exist yet, mirroring the frontend's own seed default."""
    result = await db.execute(select(CertTemplate).where(CertTemplate.org_id == org_id).limit(1))
    existing = result.scalar_one_or_none()
    if existing:
        return existing
    template = CertTemplate(
        org_id=org_id, name="Default", fields=DEFAULT_TEMPLATE_FIELDS, field_positions=DEFAULT_FIELD_POSITIONS,
    )
    db.add(template)
    await db.commit()
    await db.refresh(template)
    return template


def _generate_code(course_title: str, learner_name: str) -> str:
    prefix = "".join(w[0] for w in course_title.split()[:3]).upper() or "CERT"
    initials = "".join(w[0] for w in learner_name.split()[:2]).upper() or "XX"
    return f"{prefix}-{secrets.randbelow(9000) + 1000}-{initials}"


async def issue_certificate(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID, course_id: uuid.UUID, template_id: uuid.UUID | None) -> Certificate:
    user_result = await db.execute(select(User).where(User.id == user_id, User.org_id == org_id))
    user = user_result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found in this organization")

    course_result = await db.execute(select(Course).where(Course.id == course_id, Course.org_id == org_id))
    course = course_result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found in this organization")

    if template_id:
        await get_template_or_404(db, template_id, org_id)  # 404s if it doesn't belong to this org
    else:
        template_id = (await ensure_org_has_a_template(db, org_id)).id

    course_title = course.title
    learner_name = user.full_name

    async def _insert(tid: uuid.UUID) -> Certificate:
        c = Certificate(
            org_id=org_id, user_id=user_id, course_id=course_id, template_id=tid,
            code=_generate_code(course_title, learner_name),
        )
        db.add(c)
        await db.flush()  # forces the FK check now, inside the savepoint below
        return c

    try:
        # A SAVEPOINT (begin_nested), not a bare commit/rollback — a
        # full session rollback expires every attribute on every object
        # still attached to this session (user/course/module included,
        # since this whole call is nested inside a bigger request like
        # submit_quiz that loaded them earlier and keeps using them
        # afterward). Rolling back to a savepoint only undoes what
        # happened inside it, so an expected recoverable failure here
        # doesn't also poison objects this function never touched.
        async with db.begin_nested():
            cert = await _insert(template_id)
    except IntegrityError:
        # The template we just resolved (an explicit template_id, or
        # whatever ensure_org_has_a_template's SELECT found) turned out
        # to not actually be insertable against — e.g. it was deleted by
        # an Org Admin between our read and this flush, or a course's
        # own certificate_template_id was left pointing at a template
        # that's since been removed (deleting a template doesn't clear
        # it off every course that references it). Either way, a 100%
        # legitimate course completion shouldn't 500 for this: recover
        # by forcing a brand-new template into existence and retrying,
        # rather than trusting any prior read.
        logger.warning(
            "issue_certificate: template %s wasn't valid at flush time for org %s — creating a fresh default template and retrying once",
            template_id, org_id,
        )
        try:
            async with db.begin_nested():
                # Explicit id, not the column's flush-time default — we
                # need a real value for template_id below BEFORE this
                # row is ever sent to the DB, not just after.
                fresh = CertTemplate(
                    id=uuid.uuid4(), org_id=org_id, name="Default",
                    fields=DEFAULT_TEMPLATE_FIELDS, field_positions=DEFAULT_FIELD_POSITIONS,
                )
                db.add(fresh)
                cert = await _insert(fresh.id)
        except IntegrityError:
            raise HTTPException(
                status_code=500,
                detail="Couldn't issue the certificate right now — your course completion was still recorded. Try again shortly.",
            )

    await db.commit()
    await db.refresh(cert)
    # Best-effort WhatsApp notification — never blocks/fails certificate
    # issuance itself (see send_certificate_notification's docstring).
    await whatsapp_service.send_certificate_notification(db, user, course_title)
    return cert


async def issue_certificate_for_assessment(
    db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID, assessment_id: uuid.UUID, template_id: uuid.UUID | None,
) -> Certificate:
    """Same shape and same savepoint/retry-on-deleted-template behavior
    as issue_certificate above (kept as a separate function rather than
    a shared "subject_type" branch inside one — the course path is
    already live and working; this stays additive rather than risking
    it) — called from assessment_attempt_service once an attempt is
    evaluated as PASSED, only when Assessment.cert_template_id is set
    (see that column's own docstring)."""
    user_result = await db.execute(select(User).where(User.id == user_id, User.org_id == org_id))
    user = user_result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found in this organization")

    assessment_result = await db.execute(select(Assessment).where(Assessment.id == assessment_id, Assessment.org_id == org_id))
    assessment = assessment_result.scalar_one_or_none()
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found in this organization")

    if template_id:
        await get_template_or_404(db, template_id, org_id)
    else:
        template_id = (await ensure_org_has_a_template(db, org_id)).id

    assessment_name = assessment.name
    learner_name = user.full_name

    async def _insert(tid: uuid.UUID) -> Certificate:
        c = Certificate(
            org_id=org_id, user_id=user_id, assessment_id=assessment_id, template_id=tid,
            code=_generate_code(assessment_name, learner_name),
        )
        db.add(c)
        await db.flush()
        return c

    try:
        async with db.begin_nested():
            cert = await _insert(template_id)
    except IntegrityError:
        logger.warning(
            "issue_certificate_for_assessment: template %s wasn't valid at flush time for org %s — creating a fresh default template and retrying once",
            template_id, org_id,
        )
        try:
            async with db.begin_nested():
                fresh = CertTemplate(
                    id=uuid.uuid4(), org_id=org_id, name="Default",
                    fields=DEFAULT_TEMPLATE_FIELDS, field_positions=DEFAULT_FIELD_POSITIONS,
                )
                db.add(fresh)
                cert = await _insert(fresh.id)
        except IntegrityError:
            raise HTTPException(
                status_code=500,
                detail="Couldn't issue the certificate right now — your assessment pass was still recorded. Try again shortly.",
            )

    await db.commit()
    await db.refresh(cert)
    await whatsapp_service.send_certificate_notification(db, user, assessment_name)
    return cert


async def list_certificates(db: AsyncSession, org_id: uuid.UUID) -> list[dict]:
    # LEFT JOINs, not inner joins — a certificate earned from an
    # Assessment pass has no course_id at all (see Certificate's own
    # docstring on exactly-one-of-course_id/assessment_id), and an inner
    # join on Course would silently drop it from this list entirely.
    # subject_title falls back to whichever of the two is actually set.
    result = await db.execute(
        select(
            Certificate, _FULL_NAME.label("learner_name"),
            func.coalesce(Course.title, Assessment.name).label("course_title"),
        )
        .join(User, Certificate.user_id == User.id)
        .outerjoin(Course, Certificate.course_id == Course.id)
        .outerjoin(Assessment, Certificate.assessment_id == Assessment.id)
        .where(Certificate.org_id == org_id)
    )
    return [
        {**cert.__dict__, "learner_name": learner_name, "course_title": course_title}
        for cert, learner_name, course_title in result.all()
    ]


async def get_certificate_or_404(db: AsyncSession, cert_id: uuid.UUID, org_id: uuid.UUID) -> Certificate:
    result = await db.execute(select(Certificate).where(Certificate.id == cert_id, Certificate.org_id == org_id))
    cert = result.scalar_one_or_none()
    if cert is None:
        raise HTTPException(status_code=404, detail="Certificate not found")
    return cert


async def get_certificate_public(db: AsyncSession, code: str) -> dict:
    """No org scoping — this backs the public verification page, reachable by
    anyone with the link or QR code, same as the frontend's CertificateSharePage."""
    result = await db.execute(
        select(
            Certificate, _FULL_NAME.label("learner_name"),
            func.coalesce(Course.title, Assessment.name).label("course_title"),
        )
        .join(User, Certificate.user_id == User.id)
        .outerjoin(Course, Certificate.course_id == Course.id)
        .outerjoin(Assessment, Certificate.assessment_id == Assessment.id)
        .where(Certificate.code == code)
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=404, detail="No certificate found for this code")
    cert, learner_name, course_title = row
    return {**cert.__dict__, "learner_name": learner_name, "course_title": course_title}
