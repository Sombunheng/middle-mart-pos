from decimal import Decimal

from sqlalchemy import (
    ForeignKey,
    Numeric,
    UniqueConstraint,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class PriceGroupPrice(Base):
    __tablename__ = "price_group_prices"

    __table_args__ = (
        UniqueConstraint(
            "price_group_id",
            "product_unit_id",
            name="uq_price_group_product_unit",
        ),
        CheckConstraint(
            "price_usd >= 0",
            name="ck_price_group_price_nonnegative",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    price_group_id: Mapped[int] = mapped_column(
        ForeignKey("price_groups.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    product_unit_id: Mapped[int] = mapped_column(
        ForeignKey("product_units.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    price_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 4),
        default=Decimal("0.0000"),
        nullable=False,
    )

    price_group: Mapped["PriceGroup"] = relationship(
        back_populates="prices",
    )

    product_unit: Mapped["ProductUnit"] = relationship(
        back_populates="price_group_prices",
    )