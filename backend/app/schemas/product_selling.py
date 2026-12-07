"""
Everything the POS needs to sell a product, edited in one go from the
product form: selling units with prices, and flavors (variants).
"""

from decimal import Decimal

from pydantic import BaseModel, Field, field_validator, model_validator


class SellingUnitIn(BaseModel):
    unit_id: int = Field(gt=0)
    factor: int = Field(ge=1)  # base units inside one of this unit (1 for the base unit)
    price_usd: Decimal = Field(ge=0, max_digits=12, decimal_places=4)


class SellingVariantIn(BaseModel):
    id: int | None = Field(default=None, gt=0)  # empty = new flavor
    name: str = Field(min_length=1, max_length=100)
    barcode: str | None = Field(default=None, max_length=100)
    # Only used for new flavors: stock to start with, in base units.
    opening_stock: int = Field(default=0, ge=0, le=1_000_000)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Flavor name is required")
        return v

    @field_validator("barcode", mode="before")
    @classmethod
    def _barcode(cls, v):
        if v is None:
            return None
        v = str(v).strip()
        return v or None


class SellingSetupIn(BaseModel):
    units: list[SellingUnitIn] = Field(min_length=1, max_length=10)
    variants: list[SellingVariantIn] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def _check(self):
        if self.units[0].factor != 1:
            raise ValueError("The first selling unit must be the base unit (contains 1)")

        unit_ids = [u.unit_id for u in self.units]
        if len(set(unit_ids)) != len(unit_ids):
            raise ValueError("Each selling unit can only be added once")

        factors = [u.factor for u in self.units]
        if len(set(factors)) != len(factors):
            raise ValueError("Two selling units cannot contain the same number of base units")

        names = [v.name.lower() for v in self.variants]
        if len(set(names)) != len(names):
            raise ValueError("Flavor names must be different")

        barcodes = [v.barcode for v in self.variants if v.barcode]
        if len(set(barcodes)) != len(barcodes):
            raise ValueError("Two flavors cannot have the same barcode")

        return self


class SellingUnitOut(BaseModel):
    product_unit_id: int
    unit_id: int
    factor: int
    price_usd: Decimal | None


class SellingVariantOut(BaseModel):
    id: int
    name: str
    sku: str
    barcode: str | None
    stock_base: int


class SellingSetupOut(BaseModel):
    units: list[SellingUnitOut]
    variants: list[SellingVariantOut]
