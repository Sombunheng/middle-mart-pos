
from pydantic import BaseModel, ConfigDict, Field


class ProductVariantCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    sku: str = Field(min_length=1, max_length=50)
    barcode: str | None = Field(default=None, max_length=100)
    image_url: str | None = Field(default=None, max_length=500)
    min_stock_base: int = Field(default=0, ge=0)


class ProductVariantUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    sku: str | None = Field(default=None, min_length=1, max_length=50)
    barcode: str | None = Field(default=None, max_length=100)
    image_url: str | None = Field(default=None, max_length=500)
    min_stock_base: int | None = Field(default=None, ge=0)
    is_active: bool | None = None


class ProductVariantResponse(BaseModel):
    id: int
    product_id: int
    name: str
    sku: str
    barcode: str | None
    image_url: str | None
    min_stock_base: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)
