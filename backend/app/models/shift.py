from datetime import datetime , timezone
from sqlalchemy import (
    ForeignKey, DateTime, Numeric , CheckConstraint
)
from sqlalchemy.orm import Mapped, mapped_column , relationship 

from app.core.database import Base
from decimal import Decimal

class Shift(Base):
    __tablename__ = "shifts"


    __table_args__ = (
        CheckConstraint(
            "opening_cash_usd >= 0",
            name="ck_shift_opening_usd_nonnegative",
        ),
        CheckConstraint(
            "opening_cash_khr >= 0",
            name="ck_shift_opening_khr_nonnegative",
        ),
        CheckConstraint(
            "closing_cash_usd IS NULL OR closing_cash_usd >= 0",
            name="ck_shift_closing_usd_nonnegative",
        ),
        CheckConstraint(
            "closing_cash_khr IS NULL OR closing_cash_khr >= 0",
            name="ck_shift_closing_khr_nonnegative",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    cashier_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )

    opened_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    opening_cash_usd: Mapped[float] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    opening_cash_khr: Mapped[float] = mapped_column(
        Numeric(14, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    closing_cash_usd: Mapped[float | None] = mapped_column(
        Numeric(12, 2),
        nullable=True,
    )

    closing_cash_khr: Mapped[float | None] = mapped_column(
        Numeric(14, 2),
        nullable=True,
    )

    cashier: Mapped["User"] = relationship()
    sales: Mapped[list["Sale"]] = relationship(back_populates="shift")