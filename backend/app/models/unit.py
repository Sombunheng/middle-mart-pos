from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base

class Unit(Base):
    __tablename__ = "units"

    id: Mapped[int] = mapped_column(primary_key=True)
    name_en: Mapped[str] = mapped_column(String(50), nullable=False)
    name_km: Mapped[str] = mapped_column(String(50), nullable=False)

    product_units: Mapped[list["ProductUnit"]] = relationship(
    back_populates="unit",
    )

    sale_items: Mapped[list["SaleItem"]] = relationship(
        back_populates="unit",
    )

    purchase_items: Mapped[list["PurchaseItem"]] = relationship(
        back_populates="unit",
    )