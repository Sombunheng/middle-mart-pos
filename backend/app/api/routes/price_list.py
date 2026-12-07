"""
Price list: every product with its flavors, selling units and the price of
each flavor in each unit (a flavor's price comes from its price group).
Read only. Prices are changed through /price-groups/{id}/prices.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.price_group import PriceGroup
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.services.pricing_service import main_price_group


router = APIRouter(
    prefix="/price-list",
    tags=["Price List"],
)


@router.get(
    "/",
    dependencies=[Depends(get_current_user)],
)
def get_price_list(db: Session = Depends(get_db)):
    products = (
        db.query(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.variants),
            selectinload(Product.product_units).selectinload(ProductUnit.unit),
            selectinload(Product.price_groups).selectinload(PriceGroup.prices),
        )
        .order_by(Product.name_en)
        .all()
    )

    result = []
    for product in products:
        # Only look up the main group when one exists (never create one on a GET)
        main_group = main_price_group(db, product) if product.price_groups else None

        result.append({
            "id": product.id,
            "sku": product.sku,
            "name_en": product.name_en,
            "name_km": product.name_km,
            "is_active": product.is_active,
            "cost_usd": str(product.cost_usd),
            "category_id": product.category_id,
            "category_name": product.category.name_en if product.category else None,
            "main_price_group_id": main_group.id if main_group else None,
            "units": [
                {
                    "product_unit_id": pu.id,
                    "unit_id": pu.unit_id,
                    "name_en": pu.unit.name_en,
                    "name_km": pu.unit.name_km,
                    "level": pu.level,
                    "factor": pu.factor,
                }
                for pu in sorted(product.product_units, key=lambda pu: pu.level)
            ],
            "price_groups": [
                {
                    "id": group.id,
                    "name": group.name,
                    # prices[product_unit_id] = price in USD
                    "prices": {
                        str(price.product_unit_id): str(price.price_usd)
                        for price in group.prices
                    },
                }
                for group in sorted(product.price_groups, key=lambda g: g.id)
            ],
            "variants": [
                {
                    "id": v.id,
                    "name": v.name,
                    "sku": v.sku,
                    "barcode": v.barcode,
                    "is_active": v.is_active,
                    "price_group_id": v.price_group_id,
                }
                for v in sorted(product.variants, key=lambda v: v.name)
            ],
        })

    return result
