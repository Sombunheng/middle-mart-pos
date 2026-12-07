from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ShiftOpen(BaseModel):
    opening_cash_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    opening_cash_khr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=14,
        decimal_places=2,
    )


class ShiftClose(BaseModel):
    closing_cash_usd: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    closing_cash_khr: Decimal = Field(
        ge=0,
        max_digits=14,
        decimal_places=2,
    )


class ShiftResponse(BaseModel):
    id: int
    cashier_id: int
    opened_at: datetime
    closed_at: datetime | None

    opening_cash_usd: Decimal
    opening_cash_khr: Decimal

    closing_cash_usd: Decimal | None
    closing_cash_khr: Decimal | None

    model_config = ConfigDict(from_attributes=True)