from datetime import datetime , timezone
from sqlalchemy import (
    String, Numeric, ForeignKey, DateTime, Text
)
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from sqlalchemy import CheckConstraint
from decimal import Decimal

class CustomerLedger(Base):
    __tablename__ = "customer_ledger"

    __table_args__ = (
        CheckConstraint(
            "type IN ('credit_sale', 'repayment', 'adjustment')" ,
            name="check_customer_ledger_type",
        ),
        CheckConstraint(
            "(type = 'credit_sale' AND amount_usd > 0) "
            "OR (type = 'repayment' AND amount_usd < 0) "
            "OR (type = 'adjustment' AND amount_usd != 0)",
            name="ck_customer_ledger_sign",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id"),
        nullable=False,
        index=True,
    )

    type: Mapped[str] = mapped_column(String(30), nullable=False)

    amount_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
    )

    sale_id: Mapped[int | None] = mapped_column(
        ForeignKey("sales.id"),
        index=True,
    )

    payment_id: Mapped[int | None] = mapped_column(
        ForeignKey("payments.id"),
        index=True,
    )

    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    customer: Mapped["Customer"] = relationship(
    back_populates="ledger_entries",
    )

    sale: Mapped["Sale | None"] = relationship(
        back_populates="ledger_entries",
    )

    payment: Mapped["Payment | None"] = relationship(
        back_populates="ledger_entries",
    )

    created_by_user: Mapped["User"] = relationship(
        back_populates="ledger_entries",
        foreign_keys=[created_by],
    )

