from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# CREATE EXCHANGE RATE
class ExchangeRateCreate(BaseModel):

    usd_buy_rate: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2,
    )

    usd_sell_rate: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2,
    )


# EXCHANGE RATE RESPONSE
class ExchangeRateResponse(BaseModel):

    id: int

    # Legacy field for historical records
    usd_to_khr: Decimal | None = None

    # New exchange rates
    usd_buy_rate: Decimal | None = None
    usd_sell_rate: Decimal | None = None

    effective_at: datetime
    created_by: int

    model_config = ConfigDict(from_attributes=True)