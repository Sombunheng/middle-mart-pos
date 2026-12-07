
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class SaleItemCreate(BaseModel):
    sale_id: int
    variant_id: int
    unit_id: int
    qty: int = Field(gt=0)

    discount_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=12,
        decimal_places=2,
    )


class SaleItemResponse(BaseModel):
    id: int
    sale_id: int
    variant_id: int
    unit_id: int
    qty: int
    factor: int
    unit_price_usd: Decimal
    discount_usd: Decimal
    line_total_usd: Decimal

    model_config = ConfigDict(from_attributes=True)
