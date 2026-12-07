
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# -------------------------
# Price Group Schemas
# -------------------------

class PriceGroupCreate(BaseModel):
    product_id: int
    name: str = Field(min_length=1, max_length=100)


class PriceGroupUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=1,
        max_length=100
    )


class PriceGroupPriceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_unit_id: int
    price_usd: Decimal


class PriceGroupResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    name: str
    prices: list[PriceGroupPriceResponse] = Field(
        default_factory=list
    )


# -------------------------
# Price Schemas
# -------------------------

class PriceGroupPriceCreate(BaseModel):
    product_unit_id: int
    price_usd: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=4
    )


class PriceGroupPriceUpdate(BaseModel):
    price_usd: Decimal = Field(
        ge=0,
        max_digits=12,
        decimal_places=4
    )
