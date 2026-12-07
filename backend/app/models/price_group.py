from sqlalchemy import (
    String,
    ForeignKey,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class PriceGroup(Base):
    __tablename__ = "price_groups"

    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "name",
            name="uq_price_group_product_name",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    product: Mapped["Product"] = relationship(
        back_populates="price_groups",
    )

    variants: Mapped[list["ProductVariant"]] = relationship(
        back_populates="price_group",
    )

    prices: Mapped[list["PriceGroupPrice"]] = relationship(
        back_populates="price_group",
        cascade="all, delete-orphan",
    )