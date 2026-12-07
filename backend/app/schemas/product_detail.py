from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from app.schemas.product import ProductResponse


class NamePair(BaseModel):
    id: int
    name_en: str
    name_km: str


class DetailUnit(BaseModel):
    product_unit_id: int
    unit: NamePair
    factor: int
    price_usd: Decimal | None
    cost_usd: Decimal  # product cost x factor
    profit_usd: Decimal | None
    margin_percent: Decimal | None


class DetailVariant(BaseModel):
    id: int
    name: str
    sku: str
    barcode: str | None
    image_url: str | None
    is_active: bool
    stock_base: int
    min_stock_base: int
    low_stock: bool


class SalesSummary(BaseModel):
    days: int
    invoices: int
    qty_base: int  # base units sold
    revenue_usd: Decimal


class StockHistoryRow(BaseModel):
    id: int
    created_at: datetime
    variant_name: str
    type: str
    qty_base: int
    note: str | None
    user_name: str | None


class ProductDetail(BaseModel):
    product: ProductResponse
    category: NamePair | None
    base_unit: NamePair | None
    units: list[DetailUnit]
    variants: list[DetailVariant]
    total_stock_base: int
    sales_30_days: SalesSummary
    sales_all_time: SalesSummary
    stock_history: list[StockHistoryRow]
