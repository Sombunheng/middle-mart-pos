from sqlalchemy import String, ForeignKey, Numeric, Integer, Boolean
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from decimal import Decimal

class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)

    sku: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    name_en: Mapped[str] = mapped_column(String(150), nullable=False)
    name_km: Mapped[str] = mapped_column(String(150), nullable=False)

    category_id: Mapped[int] = mapped_column(
        ForeignKey("categories.id"),
        nullable=False,
    )

    base_unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id"),
        nullable=False,
    )

    cost_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 4),
        default=Decimal("0.0000"),
        nullable=False,
    )

    min_stock_base: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    # Public path of the uploaded photo, e.g. /uploads/products/12-ab12cd.jpg
    image_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    category: Mapped["Category"] = relationship(
    back_populates="products"
    )

    product_units: Mapped[list["ProductUnit"]] = relationship(
    back_populates="product",
    )

    price_groups: Mapped[list["PriceGroup"]] = relationship(
        back_populates="product",
        cascade="all, delete-orphan",
    )
    

    base_unit: Mapped["Unit"] = relationship()

    variants: Mapped[list["ProductVariant"]] = relationship(
    back_populates="product",
    )

    @property
    def setup_issue(self) -> str | None:
        """Why the POS cannot sell this product yet, or None when it can."""
        active = [v for v in self.variants if v.is_active]
        if not active:
            return "No flavor"
        base = next((pu for pu in self.product_units if pu.level == 1), None)
        if base is None:
            return "No selling unit"
        for variant in active:
            group = next((g for g in self.price_groups if g.id == variant.price_group_id), None)
            if group is None or not any(p.product_unit_id == base.id for p in group.prices):
                return "No price"
        return None

