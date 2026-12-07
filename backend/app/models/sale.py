from datetime import datetime , timezone
from sqlalchemy import (
    String, ForeignKey, Numeric, DateTime
)
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from decimal import Decimal
from sqlalchemy import CheckConstraint

class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (
        CheckConstraint(
            "status IN ('completed', 'voided', 'refunded')",
            name="ck_sales_status",
        ),
        CheckConstraint("debt_usd >= 0", name="ck_sales_debt_nonneg"),
        CheckConstraint("exchange_rate > 0", name="ck_sales_rate_positive"),
        CheckConstraint("subtotal_usd >= 0", name="ck_sales_subtotal_nonneg"),
        CheckConstraint("discount_usd >= 0", name="ck_sales_discount_nonneg"),
        CheckConstraint("total_usd >= 0", name="ck_sales_total_nonneg"),
        CheckConstraint("paid_usd >= 0", name="ck_sales_paid_nonneg"),
        CheckConstraint("paid_usd <= total_usd", name="ck_sales_paid_lte_total"),
        CheckConstraint("discount_usd <= subtotal_usd", name="ck_sales_discount_lte_subtotal"),
        CheckConstraint("sale_type IN ('small', 'big')",name="check_sale_type",),
        CheckConstraint(
            "usd_buy_rate > 0",
            name="ck_sales_usd_buy_rate_positive",
        ),
        CheckConstraint(
            "usd_sell_rate > 0",
            name="ck_sales_usd_sell_rate_positive",
        ),
        CheckConstraint(
            "change_currency IN ('USD', 'KHR')",
            name="ck_sales_change_currency",
        ),
        CheckConstraint(
            "change_amount >= 0",
            name="ck_sales_change_amount_nonneg",
        ),
        )

    id: Mapped[int] = mapped_column(primary_key=True)

    invoice_no: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )

    cashier_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    shift_id: Mapped[int] = mapped_column(
        ForeignKey("shifts.id"),
        nullable=False,
        index=True,    
    )

    sale_type: Mapped[str] = mapped_column(
    String(10),
    default="small",
    server_default="small",
    nullable=False,
    )

    usd_buy_rate: Mapped[Decimal] = mapped_column(
    Numeric(10, 2),
    nullable=True,
    )

    usd_sell_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )

    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id"),
        index=True,
    )

    subtotal_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    discount_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    total_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    exchange_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    paid_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    debt_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    change_currency: Mapped[str] = mapped_column(
    String(3),
    default="USD",
    nullable=False,
    )

    change_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2),
        default=Decimal("0.00"),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="completed",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        index=False,
    )

    cashier: Mapped["User"] = relationship(
        back_populates="sales",
        foreign_keys=[cashier_id],
    )

    shift: Mapped["Shift"] = relationship(back_populates="sales")
    customer: Mapped["Customer | None"] = relationship(back_populates="sales")

    items: Mapped[list["SaleItem"]] = relationship(
        back_populates="sale", cascade="all, delete-orphan"
    )
    payments: Mapped[list["Payment"]] = relationship(back_populates="sale")

    ledger_entries: Mapped[list["CustomerLedger"]] = relationship(
        back_populates="sale",
    )
