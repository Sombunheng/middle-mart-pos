
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# CREATE PURCHASE ITEM
class PurchaseItemCreate(BaseModel):
    purchase_id: int
    product_id: int
    unit_id: int

    qty: int = Field(gt=0)

    cost_usd: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=4,
    )


# UPDATE PURCHASE ITEM
class PurchaseItemUpdate(BaseModel):
    product_id: int | None = None
    unit_id: int | None = None

    qty: int | None = Field(default=None, gt=0)

    cost_usd: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=12,
        decimal_places=4,
    )


# PURCHASE ITEM RESPONSE
class PurchaseItemResponse(BaseModel):
    id: int
    purchase_id: int
    product_id: int
    unit_id: int
    qty: int
    factor: int
    cost_usd: Decimal

    model_config = ConfigDict(from_attributes=True)
