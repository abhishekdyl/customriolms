"""
Org-admin-defined custom course fields — same UserInfoField/UserInfoData
split as app.models.profile_field, just for a course instead of a user:
an Org Admin defines a small set of extra questions their org wants on
every course (e.g. "Internal code", "Vendor", "Compliance category")
beyond the fixed core set (title, category, dates, ...), each with its
own input type; every course then has one value per field (or none,
until it's filled in).

Two tables, same reason as profile_field.py: the field *definitions*
are few and org-scoped (CourseInfoField), while the *values* are one row
per (field, course) pair and can be added/edited/removed without ever
touching the definition (CourseInfoData).
"""
import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import ARRAY, Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class CourseFieldType(str, enum.Enum):
    INPUT = "input"         # single-line text
    TEXTAREA = "textarea"   # multi-line text
    CHECKBOX = "checkbox"   # boolean, stored as "true"/"false" in value
    RADIO = "radio"         # exactly one of `options`
    SELECT = "select"       # exactly one of `options`, dropdown
    DATETIME = "datetime"   # stored as an ISO-8601 string in value, same as every other type here


class CourseInfoField(Base):
    """One custom field an Org Admin has defined for their org's
    courses. Deleting a field cascades to every course's stored value
    for it (CourseInfoData.field) — there's nothing meaningful left to
    keep once the question itself is gone."""
    __tablename__ = "course_info_fields"
    __table_args__ = (UniqueConstraint("org_id", "shortname", name="uq_course_info_fields_org_shortname"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    # Machine-safe identifier (lowercase, no spaces) — unique per org,
    # used as the JSON key when posting values; `name` is the human
    # label actually shown on the Add/Edit Course form.
    shortname: Mapped[str] = mapped_column(String(100), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    field_type: Mapped[CourseFieldType] = mapped_column(Enum(CourseFieldType, name="coursefieldtype"), nullable=False)
    # Only meaningful for RADIO/SELECT — the fixed choice list. Empty for
    # every other type.
    options: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sortorder: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    values: Mapped[list["CourseInfoData"]] = relationship(back_populates="field", cascade="all, delete-orphan")


class CourseInfoData(Base):
    """One course's value for one custom field. Absence of a row means
    "never filled in" (distinct from an explicit empty string), which is
    how a `required` field's "missing" state is detected without a
    separate flag."""
    __tablename__ = "course_info_data"
    __table_args__ = (UniqueConstraint("field_id", "course_id", name="uq_course_info_data_field_course"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    field_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("course_info_fields.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    value: Mapped[str | None] = mapped_column(Text, nullable=True)

    field: Mapped["CourseInfoField"] = relationship(back_populates="values")
