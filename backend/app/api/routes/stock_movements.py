
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission

from app.models.stock_movement import StockMovement
from app.models.product_variant import ProductVariant

from app.schemas.stock_moment import (
    StockAdjustmentCreate,
    StockMovementResponse,
)


router = APIRouter(
    prefix="/stock-movements",
    tags=["Stock Movements"],
)


# CREATE STOCK ADJUSTMENT
@router.post(
    "/adjustment",
    response_model=StockMovementResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_stock_adjustment(
    movement_data: StockAdjustmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("inventory.adjust")),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == movement_data.variant_id
    ).with_for_update().first()

    if not variant:
        raise HTTPException(
            status_code=404,
            detail="Product variant not found",
        )

    current_stock = db.query(
        func.coalesce(func.sum(StockMovement.qty_base), 0)
    ).filter(
        StockMovement.variant_id == variant.id
    ).scalar()

    new_stock = current_stock + movement_data.qty_base

    if new_stock < 0:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient stock. Current stock: {current_stock}",
        )

    movement = StockMovement(
        variant_id=variant.id,
        qty_base=movement_data.qty_base,
        type="adjustment",
        note=movement_data.note.strip(),
        created_by=current_user.id,
    )

    try:
        db.add(movement)
        db.commit()
        db.refresh(movement)
        return movement

    except Exception:
        db.rollback()
        raise


# GET ALL STOCK MOVEMENTS
@router.get(
    "/",
    response_model=list[StockMovementResponse],
)
def get_stock_movements(
    variant_id: int | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = db.query(StockMovement)

    if variant_id is not None:
        query = query.filter(
            StockMovement.variant_id == variant_id
        )

    return query.order_by(
        StockMovement.created_at.desc()
    ).all()


# GET MOVEMENT HISTORY BY VARIANT
@router.get(
    "/variant/{variant_id}",
    response_model=list[StockMovementResponse],
)
def get_variant_stock_history(
    variant_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id
    ).first()

    if not variant:
        raise HTTPException(
            status_code=404,
            detail="Product variant not found",
        )

    return db.query(StockMovement).filter(
        StockMovement.variant_id == variant_id
    ).order_by(
        StockMovement.created_at.desc()
    ).all()


# GET CURRENT STOCK BY VARIANT
@router.get(
    "/stock/{variant_id}",
)
def get_variant_stock(
    variant_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id
    ).first()

    if not variant:
        raise HTTPException(
            status_code=404,
            detail="Product variant not found",
        )

    current_stock = db.query(
        func.coalesce(func.sum(StockMovement.qty_base), 0)
    ).filter(
        StockMovement.variant_id == variant_id
    ).scalar()

    return {
        "variant_id": variant_id,
        "current_stock_base": current_stock,
    }
