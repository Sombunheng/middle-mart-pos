from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Numeric,
    DateTime,
    ForeignKey,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ExchangeRate(Base):
    __tablename__ = "exchange_rates"

    __table_args__ = (
        CheckConstraint(
            "usd_buy_rate > 0",
            name="ck_exchange_rate_buy_positive",
        ),
        CheckConstraint(
            "usd_sell_rate > 0",
            name="ck_exchange_rate_sell_positive",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    usd_buy_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )

    usd_sell_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )

    effective_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )

    created_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )

    created_by_user: Mapped["User"] = relationship(
        back_populates="exchange_rates",
        foreign_keys=[created_by],
    )