from datetime import datetime , timezone
from sqlalchemy import (
    String, ForeignKey, Numeric, DateTime
)
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from sqlalchemy import CheckConstraint
from decimal import Decimal


class Payment(Base):
    __tablename__ = "payments"

    __table_args__ = (
        CheckConstraint("currency IN ('USD', 'KHR')", name="ck_payments_currency"),
        CheckConstraint("method IN ('cash', 'aba', 'wing', 'card')", name="ck_payments_method"),
        CheckConstraint("amount > 0", name="ck_payments_amount_positive"),
        CheckConstraint("exchange_rate > 0", name="ck_payments_rate_positive"),
        CheckConstraint(
        "(sale_id IS NOT NULL AND customer_id IS NULL) OR "
        "(sale_id IS NULL AND customer_id IS NOT NULL)",
        name="ck_payments_exactly_one_target",
    )
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    sale_id: Mapped[int | None] = mapped_column(
        ForeignKey("sales.id"),
        index=True,
    )

    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id"),
        index=True,
    )

    # The shift whose drawer took this money, when it differs from the sale's
    # own shift (money taken while editing an invoice later). Empty = the sale's shift.
    shift_id: Mapped[int | None] = mapped_column(
        ForeignKey("shifts.id"),
        nullable=True,
    )

    currency: Mapped[str] = mapped_column(String(3), nullable=False)

    amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2),
        nullable=False,
    )

    exchange_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )

    amount_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
    )

    method: Mapped[str] = mapped_column(String(20), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)  # new: who took the money

    sale: Mapped["Sale | None"] = relationship(back_populates="payments")
    customer: Mapped["Customer | None"] = relationship(
        back_populates="payments"
    )
    created_by_user: Mapped["User"] = relationship(
        back_populates="payments",
        foreign_keys=[created_by],
    )

    ledger_entries: Mapped[list["CustomerLedger"]] = relationship(
        back_populates="payment",
    )