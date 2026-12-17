from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, Numeric, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ShopSetting(Base):
    """Shop details printed on receipts, plus a few shop-wide options.

    The table holds a single row (id = 1).
    """

    __tablename__ = "shop_settings"

    __table_args__ = (
        CheckConstraint("id = 1", name="ck_shop_settings_single_row"),
        CheckConstraint("big_invoice_min_usd >= 0", name="ck_shop_settings_big_invoice_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, default=1)

    name_en: Mapped[str] = mapped_column(String(150), nullable=False, default="MIDDLE MART")
    name_km: Mapped[str] = mapped_column(String(150), nullable=False, default="មីឌល ម៉ាត")
    address: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    phone: Mapped[str] = mapped_column(String(100), nullable=False, default="")

    # Telegram link customers use to ask for an online shop account
    telegram_url: Mapped[str | None] = mapped_column(String(300), nullable=True)

    # Extra line printed at the bottom of receipts and invoices
    receipt_footer: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Sales at or above this amount default to the big A5 invoice
    big_invoice_min_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("50.00")
    )

    # Admin switch: when on, the POS and online shop can sell items whose
    # stock is 0 or too low, and stock may go below zero.
    allow_negative_stock: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
