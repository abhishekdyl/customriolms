import uuid

from pydantic import BaseModel


class CategoryCreate(BaseModel):
    name: str
    color: str = "#3D5AFE"
    description: str | None = None
    parent_id: uuid.UUID | None = None


class CategoryUpdate(BaseModel):
    name: str
    color: str
    description: str | None = None
    parent_id: uuid.UUID | None = None


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    color: str
    description: str | None = None
    parent_id: uuid.UUID | None = None
    course_count: int = 0  # populated by the service, not a DB column

    class Config:
        from_attributes = True
