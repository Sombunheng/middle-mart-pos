
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# CREATE PURCHASE
class PurchaseCreate(BaseModel):
    supplier_id: int


# PURCHASE RESPONSE
class PurchaseResponse(BaseModel):
    id: int
    supplier_id: int
    total_usd: Decimal
    created_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# RECEIVE A PURCHASE (purchase + lines + stock in one step)
class ReceiveItemIn(BaseModel):
    variant_id: int
    product_unit_id: int
    qty: int = Field(gt=0)
    # price paid for ONE of the chosen unit (e.g. one case)
    cost_usd: Decimal = Field(ge=0, max_digits=12, decimal_places=4)


class PurchaseReceive(BaseModel):
    supplier_id: int
    items: list[ReceiveItemIn] = Field(min_length=1, max_length=500)
    note: str | None = Field(default=None, max_length=500)
    # Also set each product's cost price from this purchase
    update_cost: bool = False
