
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.stock_movement import StockMovement
from app.models.product_variant import ProductVariant


def get_variant_stock(db: Session, variant_id: int) -> int:
    stock = (
        db.query(
            func.coalesce(
                func.sum(StockMovement.qty_base), 0
            )
        )
        .filter(StockMovement.variant_id == variant_id)
        .scalar()
    )

    return int(stock)


def get_all_variant_stocks(db: Session):
    return (
        db.query(
            ProductVariant.id.label("variant_id"),
            ProductVariant.product_id,
            ProductVariant.name.label("variant_name"),
            ProductVariant.sku,
            ProductVariant.min_stock_base,
            func.coalesce(
                func.sum(StockMovement.qty_base), 0
            ).label("current_stock"),
        )
        .outerjoin(
            StockMovement,
            StockMovement.variant_id == ProductVariant.id,
        )
        .filter(ProductVariant.is_active.is_(True))
        .group_by(ProductVariant.id)
        .all()
    )


def is_low_stock(db: Session, variant_id: int) -> bool:
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id
    ).first()

    if not variant:
        return False

    current_stock = get_variant_stock(db, variant_id)

    return current_stock <= variant.min_stock_base
