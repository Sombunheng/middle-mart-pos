
from decimal import Decimal

from sqlalchemy import (
    ForeignKey,
    Numeric,
    Integer,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class SaleItem(Base):
    __tablename__ = "sale_items"

    __table_args__ = (
        CheckConstraint("qty > 0", name="check_sale_item_qty"),
        CheckConstraint("factor > 0", name="check_sale_item_factor"),
        CheckConstraint(
            "unit_price_usd >= 0",
            name="check_sale_item_price",
        ),
        CheckConstraint(
            "discount_usd >= 0",
            name="check_sale_item_discount",
        ),
        CheckConstraint(
            "line_total_usd >= 0",
            name="check_sale_item_total",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    sale_id: Mapped[int] = mapped_column(
        ForeignKey("sales.id"),
        nullable=False,
        index=True,
    )

    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id"),
        nullable=False,
        index=True,
    )

    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id"),
        nullable=False,
    )

    qty: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    factor: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    unit_price_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 4),
        default=Decimal("0.0000"),
        nullable=False,
    )

    discount_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    line_total_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    sale: Mapped["Sale"] = relationship(
        back_populates="items",
    )

    variant: Mapped["ProductVariant"] = relationship(
        back_populates="sale_items",
    )

    unit: Mapped["Unit"] = relationship()
