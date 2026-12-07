from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


ORDER_STATUSES = ("pending", "confirmed", "ready", "completed", "cancelled")
# Orders staff still have to deal with
OPEN_STATUSES = ("pending", "confirmed", "ready")


class OnlineOrder(Base):
    """An order a customer placed on the online shop.

    It holds no payment and moves no stock. Staff open it in the POS, take
    payment there, and the resulting sale (sale_id) completes the order.
    """

    __tablename__ = "online_orders"

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'confirmed', 'ready', 'completed', 'cancelled')",
            name="ck_online_orders_status",
        ),
        CheckConstraint("fulfillment IN ('delivery', 'pickup')", name="ck_online_orders_fulfillment"),
        CheckConstraint("subtotal_usd >= 0", name="ck_online_orders_subtotal_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), nullable=False, index=True)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    fulfillment: Mapped[str] = mapped_column(String(20), nullable=False)

    # Contact and delivery details as the customer entered them for this order
    contact_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    map_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Price when ordered; the final price is set by the POS sale
    subtotal_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))

    sale_id: Mapped[int | None] = mapped_column(ForeignKey("sales.id"), nullable=True, unique=True)
    cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Staff member who last changed the status
    handled_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    customer: Mapped["Customer"] = relationship()
    sale: Mapped["Sale | None"] = relationship()
    items: Mapped[list["OnlineOrderItem"]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OnlineOrderItem.id",
    )


class OnlineOrderItem(Base):
    __tablename__ = "online_order_items"

    __table_args__ = (
        CheckConstraint("qty > 0", name="ck_online_order_items_qty"),
        CheckConstraint("unit_price_usd >= 0", name="ck_online_order_items_price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("online_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"), nullable=False)
    product_unit_id: Mapped[int] = mapped_column(ForeignKey("product_units.id"), nullable=False)
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_usd: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False)
    line_total_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    order: Mapped["OnlineOrder"] = relationship(back_populates="items")
    variant: Mapped["ProductVariant"] = relationship()
    product_unit: Mapped["ProductUnit"] = relationship()
