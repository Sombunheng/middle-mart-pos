
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


LedgerType = Literal[
    "credit_sale",
    "repayment",
    "adjustment",
]


class CustomerLedgerCreate(BaseModel):
    customer_id: int
    type: LedgerType

    amount_usd: Decimal = Field(
        gt=Decimal("-1000000000"),
        max_digits=12,
        decimal_places=2,
    )

    sale_id: int | None = None
    payment_id: int | None = None
    note: str | None = None


class CustomerLedgerResponse(BaseModel):
    id: int
    customer_id: int
    type: LedgerType
    amount_usd: Decimal
    sale_id: int | None
    payment_id: int | None
    note: str | None
    created_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Customer pays back debt (creates a payment + a repayment ledger entry)
class RepaymentCreate(BaseModel):
    customer_id: int
    currency: Literal["USD", "KHR"]
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    method: Literal["cash", "aba", "wing", "card"]
    note: str | None = Field(default=None, max_length=500)


# Manager correction of a customer's balance (+ adds debt, - removes debt)
class LedgerAdjustmentCreate(BaseModel):
    customer_id: int
    amount_usd: Decimal = Field(max_digits=12, decimal_places=2)
    note: str = Field(min_length=1, max_length=500)
