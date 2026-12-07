
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from datetime import datetime, timezone



class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True
    )
    username: Mapped[str] = mapped_column(
        String(100), unique=True, nullable=False, index=True
    )
    password_hash: Mapped[str] = mapped_column(
        String(255), nullable=False
    )
    full_name: Mapped[str] = mapped_column(
        String(150), nullable=False
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id"), nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )
    # Custom permission keys for this user only. None = use the role's permissions.
    permissions: Mapped[list[str] | None] = mapped_column(
        JSON, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )

    role: Mapped["Role"] = relationship(
        back_populates="users"
    )

    @property
    def role_name(self) -> str | None:
        return self.role.name if self.role else None

    @property
    def custom_permissions(self) -> bool:
        return self.permissions is not None

    @property
    def effective_permissions(self) -> list[str]:
        from app.core.permissions import user_permissions

        return user_permissions(self)

    # User -> Sales (cashier)
    sales: Mapped[list["Sale"]] = relationship(
        back_populates="cashier",
        foreign_keys="Sale.cashier_id",
    )

    # User -> Shifts (cashier)
    shifts: Mapped[list["Shift"]] = relationship(
        back_populates="cashier",
        foreign_keys="Shift.cashier_id",
    )

    # User -> Purchases (creator)
    purchases: Mapped[list["Purchase"]] = relationship(
        back_populates="created_by_user",
        foreign_keys="Purchase.created_by",
    )

    # User -> Payments (creator)
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="created_by_user",
        foreign_keys="Payment.created_by",
    )

    # User -> Stock movements (creator)
    stock_movements: Mapped[list["StockMovement"]] = relationship(
        back_populates="created_by_user",
        foreign_keys="StockMovement.created_by",
    )

    # User -> Customer ledger (creator)
    ledger_entries: Mapped[list["CustomerLedger"]] = relationship(
        back_populates="created_by_user",
        foreign_keys="CustomerLedger.created_by",
    )

    # User -> Exchange rates (creator)
    exchange_rates: Mapped[list["ExchangeRate"]] = relationship(
        back_populates="created_by_user",
        foreign_keys="ExchangeRate.created_by",
    )

