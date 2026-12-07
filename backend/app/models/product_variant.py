
from sqlalchemy import (
    String,
    ForeignKey,
    Boolean,
    UniqueConstraint,
    Integer,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ProductVariant(Base):
    __tablename__ = "product_variants"

    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "name",
            name="uq_product_variant_name",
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

    sku: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )

    barcode: Mapped[str | None] = mapped_column(
        String(100),
        unique=True,
        nullable=True,
    )

    image_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    price_group_id: Mapped[int | None] = mapped_column(
    ForeignKey("price_groups.id", ondelete="RESTRICT"),
    nullable=True,
    index=True,
    )

    min_stock_base: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    # Relationships
    product: Mapped["Product"] = relationship(
    back_populates="variants",
    )

    sale_items: Mapped[list["SaleItem"]] = relationship(
        back_populates="variant",
    )

    purchase_items: Mapped[list["PurchaseItem"]] = relationship(
        back_populates="variant",
    )

    stock_movements: Mapped[list["StockMovement"]] = relationship(
        back_populates="variant",
    )

    

    price_group: Mapped["PriceGroup | None"] = relationship(
        back_populates="variants",
    )
