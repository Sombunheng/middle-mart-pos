
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
)


# One item in the checkout request
class SaleItemCreate(BaseModel):

    variant_id: int = Field(gt=0)

    product_unit_id: int = Field(gt=0)

    qty: int = Field(gt=0)

    # Custom selling price for one unit, set by the cashier.
    # Leave empty to use the price from the product's price group.
    unit_price_usd: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=12,
        decimal_places=4,
    )

    discount_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=12,
        decimal_places=2,
    )


# One payment in the checkout request
class PaymentCreate(BaseModel):

    currency: Literal["USD", "KHR"]

    amount: Decimal = Field(
        gt=0,
        max_digits=14,
        decimal_places=2,
    )

    method: Literal["cash", "aba", "wing", "card"]


# Complete checkout request
class SaleCreate(BaseModel):

    # Leave empty to let the server generate one (INV-YYYYMMDD-000123).
    invoice_no: str | None = Field(
        default=None,
        min_length=1,
        max_length=50,
    )

    shift_id: int = Field(gt=0)

    customer_id: int | None = Field(
        default=None,
        gt=0,
    )

    sale_type: Literal["small", "big"] = "small"

    discount_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        decimal_places=2,
    )

    # Cashier chooses the currency for change.
    change_currency: Literal["USD", "KHR"] = "USD"

    payments: list[PaymentCreate] = Field(
        default_factory=list,
    )

    items: list[SaleItemCreate] = Field(
        min_length=1,
    )

    # Set when the cashier is completing an online order. The order is marked
    # completed and linked to this sale; the customer must match the order.
    online_order_id: int | None = Field(
        default=None,
        gt=0,
    )


# Edit a sold invoice in place (same invoice number)
class SaleEditRequest(BaseModel):
    # The editor's open shift: money taken or given back now goes in its drawer
    shift_id: int = Field(gt=0)
    customer_id: int | None = Field(default=None, gt=0)
    sale_type: Literal["small", "big"] = "small"
    discount_usd: Decimal = Field(default=Decimal("0.00"), ge=0, decimal_places=2)
    change_currency: Literal["USD", "KHR"] = "USD"
    # Extra money taken now (what was paid before still counts)
    payments: list[PaymentCreate] = Field(default_factory=list)
    items: list[SaleItemCreate] = Field(min_length=1)
    reason: str | None = Field(default=None, max_length=300)


class SaleStatusUpdate(BaseModel):

    status: Literal["voided", "refunded"]

class SaleResponse(BaseModel):

    id: int
    invoice_no: str

    cashier_id: int
    shift_id: int
    customer_id: int | None
    sale_type: str

    subtotal_usd: Decimal
    discount_usd: Decimal
    total_usd: Decimal

    # Legacy field
    exchange_rate: Decimal

    # New exchange-rate snapshots
    usd_buy_rate: Decimal | None
    usd_sell_rate: Decimal | None

    paid_usd: Decimal
    debt_usd: Decimal
    
    change_currency: str
    change_amount: Decimal

    status: str
    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )

# Void / refund a completed sale (stock goes back, credit is cancelled)
class SaleVoid(BaseModel):
    status: Literal["voided", "refunded"] = "voided"
    reason: str = Field(min_length=1, max_length=300)
