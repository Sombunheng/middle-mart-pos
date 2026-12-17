"""One change made to an invoice after it was sold (Sales History → Edit).

The invoice keeps its number; its items and totals are changed in place.
This row keeps what it looked like before, who changed it, and any money
given back during the edit (taken from the editor's shift drawer).
"""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SaleEdit(Base):
    __tablename__ = "sale_edits"
    __table_args__ = (
        CheckConstraint("change_currency IN ('USD', 'KHR')", name="ck_sale_edits_change_currency"),
        CheckConstraint("change_amount >= 0", name="ck_sale_edits_change_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sales.id"), nullable=False, index=True)
    # Drawer used for money taken / given back during the edit
    shift_id: Mapped[int | None] = mapped_column(ForeignKey("shifts.id"), nullable=True, index=True)
    edited_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    edited_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    old_total_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    new_total_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    old_debt_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    new_debt_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # Items before the edit, one per line: "2 Carton × $12.50  Coca-Cola - Original"
    old_items: Mapped[str] = mapped_column(Text, nullable=False, default="")

    # Change given back to the customer during this edit
    change_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")
    change_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=Decimal("0.00"))
