from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    # Permission keys (see app/core/permissions.py). None = the default for this role name.
    permissions: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)

    users: Mapped[list["User"]] = relationship(
            back_populates="role",
        )

    @property
    def effective_permissions(self) -> list[str]:
        from app.core.permissions import role_permissions

        return role_permissions(self)
