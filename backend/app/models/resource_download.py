import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ResourceDownload(Base):
    """One row per hit of a learner opening/downloading a module's own file
    (a WATCH video, a READ document, or a SCORM package) — purely an audit
    trail for the admin-side "Resources Used" report (how many of the
    enrolled learners actually opened a given resource, and when).
    Deliberately NOT upserted/deduped like ModuleProgress — every open is
    its own row, so "times downloaded" and "last downloaded at" both
    reflect real repeat activity, not just a first-touch flag. Logged by
    POST .../modules/{module_id}/resource-download (see
    learn_service.log_resource_download), called by the learner's course
    viewer right as it opens a WATCH/READ/SCORM module's file — a QUIZ or
    MANUAL module has nothing to "download", so never logs here."""
    __tablename__ = "resource_downloads"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("courses.id"), nullable=False, index=True)
    module_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("modules.id"), nullable=False, index=True)
    downloaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
