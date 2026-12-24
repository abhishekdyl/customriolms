import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)

    org: Mapped["Org"] = relationship(back_populates="teams")
    # Users whose *primary* team (User.team_id) is this one — kept for
    # the handful of call sites that only ever wanted one team's worth
    # of members. For the real, possibly-several-teams membership list,
    # use `members` below instead.
    users: Mapped[list["User"]] = relationship(back_populates="team")
    # The full many-to-many membership — see TeamMembership's docstring.
    members: Mapped[list["User"]] = relationship(secondary="team_memberships", back_populates="teams")
