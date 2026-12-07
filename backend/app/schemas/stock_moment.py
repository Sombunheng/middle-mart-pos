
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StockAdjustmentCreate(BaseModel):

    variant_id: int

    qty_base: int = Field(
        description="Positive to add stock, negative to remove stock. Zero is not allowed.",
    )

    note: str = Field(
        min_length=1,
        max_length=1000,
    )


class StockMovementResponse(BaseModel):

    id: int
    variant_id: int
    qty_base: int

    type: Literal[
        "purchase",
        "sale",
        "return",
        "adjustment",
    ]

    ref_table: str | None
    ref_id: int | None
    note: str | None
    created_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
