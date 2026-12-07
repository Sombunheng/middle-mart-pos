from sqlalchemy import (
    CheckConstraint, String, ForeignKey, Numeric, Integer, SmallInteger,
    UniqueConstraint
)
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from decimal import Decimal



class ProductUnit(Base):
    __tablename__ = "product_units"

    __table_args__ = (
        UniqueConstraint(
            "product_id", "unit_id",
            name="uq_product_units_product_unit"
        ),
        UniqueConstraint(
            "product_id", "level",
            name="uq_product_units_product_level"
        ),
        CheckConstraint(
            "factor > 0",
            name="ck_product_units_factor_positive"
        ),
        CheckConstraint(
            "level > 0",
            name="ck_product_units_level_positive"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id"),
        nullable=False,
        index=True,
    )

    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id"),
        nullable=False,
    )

    level: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    factor: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    product: Mapped["Product"] = relationship(
        back_populates="product_units",
    )

    unit: Mapped["Unit"] = relationship(
        back_populates="product_units",
    )

    price_group_prices: Mapped[list["PriceGroupPrice"]] = relationship(
        back_populates="product_unit",
    )