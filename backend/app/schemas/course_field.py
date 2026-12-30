import uuid

from pydantic import BaseModel, Field, field_validator

from app.models.course_field import CourseFieldType

_SHORTNAME_RE = r"^[a-z0-9_]+$"


class CourseFieldCreate(BaseModel):
    shortname: str = Field(min_length=1, max_length=100, pattern=_SHORTNAME_RE)
    name: str = Field(min_length=1, max_length=200)
    field_type: CourseFieldType
    options: list[str] = []
    required: bool = False
    sortorder: int = 0

    @field_validator("options")
    @classmethod
    def _validate_options(cls, v: list[str], info) -> list[str]:
        field_type = info.data.get("field_type")
        if field_type in (CourseFieldType.RADIO, CourseFieldType.SELECT) and not v:
            raise ValueError("radio/select fields need at least one option")
        return [o.strip() for o in v if o.strip()]


class CourseFieldUpdate(BaseModel):
    """Deliberately excludes `shortname` and `field_type` — both are the
    identity of the field (shortname is the JSON key every stored value
    and form submission keys off; changing field_type would silently
    reinterpret every existing value). An Org Admin who wants a
    different type/key deletes and recreates it."""
    name: str | None = Field(default=None, min_length=1, max_length=200)
    options: list[str] | None = None
    required: bool | None = None
    sortorder: int | None = None


class CourseFieldOut(BaseModel):
    id: uuid.UUID
    shortname: str
    name: str
    field_type: CourseFieldType
    options: list[str]
    required: bool
    sortorder: int

    class Config:
        from_attributes = True


class CourseFieldValueOut(CourseFieldOut):
    """A field definition plus one particular course's current value
    for it — what both the Add/Edit Course form and a course's own
    "details" view render from."""
    value: str | None = None


class CourseFieldValuesUpdate(BaseModel):
    """Bulk-set one course's custom field values in one call — keyed by
    shortname (not field_id), since that's the stable, human-typeable
    identifier the frontend form was built from. Unknown shortnames are
    ignored rather than erroring, so a field an admin just deleted can't
    break an in-flight save."""
    values: dict[str, str | None] = {}
