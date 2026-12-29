import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class AuditLogOut(BaseModel):
    id: uuid.UUID
    actor_id: uuid.UUID | None = None
    actor_name: str
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    entity_label: str
    detail: str
    course_id: uuid.UUID | None = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogPage(BaseModel):
    """Paginated envelope for the Audit Log page's table: `items` is just
    this page's rows, `total` is the full filtered count (for page-count
    math), `page`/`page_size` echo back what was requested/applied."""
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int


class AuditLogBulkDeleteRequest(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1)


class AuditLogBulkDeleteResponse(BaseModel):
    deleted_count: int
