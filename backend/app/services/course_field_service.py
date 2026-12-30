import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.course_field import CourseFieldType, CourseInfoData, CourseInfoField
from app.schemas.course_field import CourseFieldCreate, CourseFieldUpdate


async def list_fields(db: AsyncSession, org_id: uuid.UUID) -> list[CourseInfoField]:
    result = await db.execute(
        select(CourseInfoField).where(CourseInfoField.org_id == org_id).order_by(CourseInfoField.sortorder, CourseInfoField.created_at)
    )
    return result.scalars().all()


async def get_field_or_404(db: AsyncSession, field_id: uuid.UUID, org_id: uuid.UUID) -> CourseInfoField:
    result = await db.execute(select(CourseInfoField).where(CourseInfoField.id == field_id, CourseInfoField.org_id == org_id))
    field = result.scalar_one_or_none()
    if field is None:
        raise HTTPException(status_code=404, detail="Custom field not found")
    return field


async def create_field(db: AsyncSession, org_id: uuid.UUID, body: CourseFieldCreate) -> CourseInfoField:
    existing = await db.execute(
        select(CourseInfoField.id).where(CourseInfoField.org_id == org_id, CourseInfoField.shortname == body.shortname)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"A field with shortname \"{body.shortname}\" already exists")

    field = CourseInfoField(
        org_id=org_id, shortname=body.shortname, name=body.name, field_type=body.field_type,
        options=body.options, required=body.required, sortorder=body.sortorder,
    )
    db.add(field)
    await db.commit()
    await db.refresh(field)
    return field


async def update_field(db: AsyncSession, field: CourseInfoField, body: CourseFieldUpdate) -> CourseInfoField:
    data = body.model_dump(exclude_unset=True)
    if "options" in data and field.field_type in (CourseFieldType.RADIO, CourseFieldType.SELECT) and not data["options"]:
        raise HTTPException(status_code=400, detail="radio/select fields need at least one option")
    for key, value in data.items():
        setattr(field, key, value)
    await db.commit()
    await db.refresh(field)
    return field


async def delete_field(db: AsyncSession, field: CourseInfoField) -> None:
    await db.delete(field)  # cascades to every CourseInfoData row for it
    await db.commit()


async def get_values_for_course(db: AsyncSession, org_id: uuid.UUID, course_id: uuid.UUID) -> list[dict]:
    """Every field defined for this org, each with this particular
    course's current value (None if never filled in) — the shape both
    the Add/Edit Course form and a course's own "details" view render
    from."""
    fields = await list_fields(db, org_id)
    if not fields:
        return []
    rows = (await db.execute(
        select(CourseInfoData).where(CourseInfoData.course_id == course_id, CourseInfoData.field_id.in_([f.id for f in fields]))
    )).scalars().all()
    value_by_field = {r.field_id: r.value for r in rows}
    return [
        {
            "id": f.id, "shortname": f.shortname, "name": f.name, "field_type": f.field_type,
            "options": f.options, "required": f.required, "sortorder": f.sortorder,
            "value": value_by_field.get(f.id),
        }
        for f in fields
    ]


async def set_values_for_course(
    db: AsyncSession, org_id: uuid.UUID, course_id: uuid.UUID, values_by_shortname: dict[str, str | None],
    commit: bool = True,
) -> None:
    """Upserts each given shortname's value. Unknown shortnames (a field
    that doesn't exist, or belongs to a different org) are silently
    skipped — see CourseFieldValuesUpdate's docstring for why.

    commit=False lets a caller that's writing the course and its field
    values in one request (Add Course) batch both into a single
    transaction instead of committing twice."""
    if not values_by_shortname:
        return
    fields = (await db.execute(
        select(CourseInfoField).where(CourseInfoField.org_id == org_id, CourseInfoField.shortname.in_(values_by_shortname.keys()))
    )).scalars().all()
    if not fields:
        return
    field_ids = [f.id for f in fields]
    existing_rows = (await db.execute(
        select(CourseInfoData).where(CourseInfoData.course_id == course_id, CourseInfoData.field_id.in_(field_ids))
    )).scalars().all()
    existing_by_field = {r.field_id: r for r in existing_rows}

    for f in fields:
        new_value = values_by_shortname.get(f.shortname)
        row = existing_by_field.get(f.id)
        if row is None:
            db.add(CourseInfoData(field_id=f.id, course_id=course_id, value=new_value))
        else:
            row.value = new_value
    if commit:
        await db.commit()
