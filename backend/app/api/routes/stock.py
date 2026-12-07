
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.deps import get_current_user
from app.services.stock_service import (
    get_variant_stock,
    get_all_variant_stocks,
)

router = APIRouter(
    prefix="/stock",
    tags=["Stock"],
)


@router.get(
    "/",
    dependencies=[Depends(get_current_user)],
)
def get_stock(
    db: Session = Depends(get_db),
):
    results = get_all_variant_stocks(db)

    return [
        {
            "variant_id": item.variant_id,
            "product_id": item.product_id,
            "variant_name": item.variant_name,
            "sku": item.sku,
            "current_stock": item.current_stock,
            "min_stock_base": item.min_stock_base,
            "is_low_stock": (
                item.current_stock <= item.min_stock_base
            ),
        }
        for item in results
    ]


@router.get(
    "/variants/{variant_id}",
    dependencies=[Depends(get_current_user)],
)
def get_stock_by_variant(
    variant_id: int,
    db: Session = Depends(get_db),
):
    return {
        "variant_id": variant_id,
        "current_stock": get_variant_stock(db, variant_id),
    }
