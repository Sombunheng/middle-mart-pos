"""
Endpoints used by the POS checkout screen.

The catalog endpoint returns everything the cashier screen needs in a single
request: products, their flavors (variants), selling units (can / pack /
box / carton ...), the price of every unit in every price group, and the
current stock of every flavor. The screen then works locally, so barcode
scans and product taps are instant.
"""

from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.price_group import PriceGroup
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.stock_movement import StockMovement


router = APIRouter(
    prefix="/pos",
    tags=["POS"],
)


@router.get(
    "/catalog",
    dependencies=[Depends(get_current_user)],
)
def get_pos_catalog(db: Session = Depends(get_db)):
    products = (
        db.query(Product)
        .filter(Product.is_active.is_(True))
        .options(
            selectinload(Product.category),
            selectinload(Product.variants),
            selectinload(Product.product_units).selectinload(ProductUnit.unit),
            selectinload(Product.price_groups).selectinload(PriceGroup.prices),
        )
        .order_by(Product.name_en)
        .all()
    )

    # Stock of every flavor, in base units, in one query.
    stock_rows = (
        db.query(
            StockMovement.variant_id,
            func.coalesce(func.sum(StockMovement.qty_base), 0),
        )
        .group_by(StockMovement.variant_id)
        .all()
    )
    stock_by_variant = {variant_id: int(qty) for variant_id, qty in stock_rows}

    catalog = []

    for product in products:
        variants = [v for v in product.variants if v.is_active]

        # A product with no sellable flavor cannot be sold yet.
        if not variants:
            continue

        units = sorted(product.product_units, key=lambda pu: pu.level)

        # prices[price_group_id][product_unit_id] = price in USD
        prices: dict[int, dict[int, Decimal]] = {}
        for group in product.price_groups:
            prices[group.id] = {
                price.product_unit_id: price.price_usd for price in group.prices
            }

        catalog.append({
            "id": product.id,
            "sku": product.sku,
            "name_en": product.name_en,
            "name_km": product.name_km,
            "category_id": product.category_id,
            "image_url": product.image_url,
            "category_name": product.category.name_en if product.category else None,
            "category_name_km": product.category.name_km if product.category else None,
            "units": [
                {
                    "product_unit_id": pu.id,
                    "unit_id": pu.unit_id,
                    "name_en": pu.unit.name_en,
                    "name_km": pu.unit.name_km,
                    "factor": pu.factor,
                    "level": pu.level,
                }
                for pu in units
            ],
            "variants": [
                {
                    "id": v.id,
                    "name": v.name,
                    "sku": v.sku,
                    "barcode": v.barcode,
                    "image_url": v.image_url,
                    "price_group_id": v.price_group_id,
                    "stock_base": stock_by_variant.get(v.id, 0),
                }
                for v in sorted(variants, key=lambda v: v.name)
            ],
            "prices": {
                str(group_id): {
                    str(unit_id): str(price) for unit_id, price in unit_prices.items()
                }
                for group_id, unit_prices in prices.items()
            },
        })

    return catalog
