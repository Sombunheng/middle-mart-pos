
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# CREATE PRODUCT UNIT
class ProductUnitCreate(BaseModel):
    product_id: int
    unit_id: int
    level: int = Field(gt=0)
    factor: int = Field(gt=0)


# UPDATE PRODUCT UNIT
class ProductUnitUpdate(BaseModel):
    level: int | None = Field(default=None, gt=0)
    factor: int | None = Field(default=None, gt=0)


# PRODUCT UNIT RESPONSE
class ProductUnitResponse(BaseModel):
    id: int
    product_id: int
    unit_id: int
    level: int
    factor: int

    model_config = ConfigDict(from_attributes=True)


# SELLING PRICE OF A PRODUCT UNIT (main price group)
class ProductUnitPrice(BaseModel):
    product_unit_id: int
    price_usd: Decimal | None


class ProductUnitPriceIn(BaseModel):
    # None clears the price
    price_usd: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=4)
