
from decimal import Decimal

from sqlalchemy import (
    ForeignKey,
    Numeric,
    Integer,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class PurchaseItem(Base):
    __tablename__ = "purchase_items"

    __table_args__ = (
        CheckConstraint(
            "qty > 0",
            name="check_purchase_item_qty",
        ),
        CheckConstraint(
            "factor > 0",
            name="check_purchase_item_factor",
        ),
        CheckConstraint(
            "cost_usd >= 0",
            name="check_purchase_item_cost",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    purchase_id: Mapped[int] = mapped_column(
        ForeignKey("purchases.id"),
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

    cost_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 4),
        default=Decimal("0.0000"),
        nullable=False,
    )

    purchase: Mapped["Purchase"] = relationship(
        back_populates="items",
    )

    variant: Mapped["ProductVariant"] = relationship(
        back_populates="purchase_items",
    )
    unit: Mapped["Unit"] = relationship()
