
from pydantic import BaseModel , Field , ConfigDict
from decimal import Decimal

from app.schemas.product_variant import ProductVariantResponse


class ProductCreate(BaseModel):
    sku : str = Field(min_length=1 , max_length=50)
    name_en: str = Field(min_length=1, max_length=150)
    name_km: str = Field(min_length=1, max_length=150)
 
    category_id: int
    base_unit_id: int

    cost_usd: Decimal = Field(ge=0, decimal_places=4)
    min_stock_base: int = Field(default=0, ge=0)

class ProductUpdate(BaseModel):
    sku : str | None = Field(default=None , min_length=1 , max_length=50)
    name_en: str |None = Field(default=None , min_length=1, max_length=150)
    name_km: str | None = Field(default=None ,min_length=1, max_length=150)
 
    category_id: int | None = None
    base_unit_id: int | None = None

    cost_usd: Decimal | None= Field( default=None , ge=0, decimal_places=4)
    min_stock_base: int | None= Field(default=None, ge=0)

class ProductResponse(BaseModel):
    id: int
    sku: str
    name_en: str
    name_km: str
    category_id: int
    base_unit_id: int
    cost_usd: Decimal
    min_stock_base: int
    image_url: str | None = None
    is_active: bool
    # Why the POS cannot sell it yet ("No flavor", "No price"...), None = ready
    setup_issue: str | None = None

    variants: list[ProductVariantResponse] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class ProductPage(BaseModel):
    """One page of the product list, plus counts for the summary cards."""
    items: list[ProductResponse]
    total: int  # rows matching the current search / filter
    page: int
    page_size: int
    # Whole catalog, for the summary cards
    total_all: int
    total_active: int
    total_inactive: int
