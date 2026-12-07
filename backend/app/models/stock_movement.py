
from datetime import datetime, timezone

from sqlalchemy import (
    Integer,
    String,
    ForeignKey,
    DateTime,
    Text,
    CheckConstraint,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class StockMovement(Base):
    __tablename__ = "stock_movements"

    __table_args__ = (
        CheckConstraint(
            "type IN ('purchase', 'sale', 'return', 'adjustment')",
            name="check_stock_movement_type",
        ),
        CheckConstraint(
            "qty_base != 0",
            name="check_stock_movement_qty_nonzero",
        ),
        Index(
            "ix_stock_movements_variant_created",
            "variant_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id"),
        nullable=False,
    )

    qty_base: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    ref_table: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    ref_id: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    note: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    variant: Mapped["ProductVariant"] = relationship(
        back_populates="stock_movements",
    )

    created_by_user: Mapped["User"] = relationship(
        back_populates="stock_movements",
        foreign_keys=[created_by],
    )
