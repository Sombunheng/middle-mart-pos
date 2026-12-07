from datetime import datetime

from sqlalchemy import String, Text, Numeric, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column , relationship

from app.core.database import Base
from decimal import Decimal


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    location: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    # Google Maps link to the customer's home (shown as a QR code)
    map_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    # Customer profile image URL or file path
    profile_image: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    # Customer bank name
    bank_name: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    credit_limit_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.0000"),
        nullable=False,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    # Online shop login (phone + password). Empty for customers who never
    # registered online; only a hash is stored, never the password.
    password_hash: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    # When staff last set the online password. Customer tokens issued before
    # this are refused, so resetting a password signs out old sessions.
    registered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    sales: Mapped[list["Sale"]] = relationship(
    back_populates="customer",
    )

    payments: Mapped[list["Payment"]] = relationship(
        back_populates="customer",
    )

    ledger_entries: Mapped[list["CustomerLedger"]] = relationship(
        back_populates="customer",
    )

    @property
    def has_online_account(self) -> bool:
        return self.password_hash is not None
