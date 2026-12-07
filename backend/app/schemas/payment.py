
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


PaymentCurrency = Literal["USD", "KHR"]

PaymentMethod = Literal[
    "cash",
    "aba",
    "wing",
    "card",
]


class PaymentCreate(BaseModel):
    sale_id: int | None = None
    customer_id: int | None = None

    currency: PaymentCurrency
    amount: Decimal = Field(
        gt=0,
        max_digits=14,
        decimal_places=2,
    )

    exchange_rate: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2,
    )

    method: PaymentMethod


class PaymentResponse(BaseModel):
    id: int
    sale_id: int | None
    customer_id: int | None

    currency: PaymentCurrency
    amount: Decimal
    exchange_rate: Decimal
    amount_usd: Decimal

    method: PaymentMethod
    created_at: datetime
    created_by: int

    model_config = ConfigDict(from_attributes=True)
