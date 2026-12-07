"""
Inventory page: current stock of every flavor (with names, units and value)
and a searchable, paged history of stock movements.

Stock changes are made with POST /stock-movements/adjustment (or by sales and
purchases); these endpoints are read only.
"""

from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.stock_movement import StockMovement
from app.models.user import User


router = APIRouter(
    prefix="/inventory",
    tags=["Inventory"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/")
def get_inventory(db: Session = Depends(get_db)):
    # Stock and last movement of every flavor, in one query
    totals = {
        variant_id: (int(qty), last_at)
        for variant_id, qty, last_at in (
            db.query(
                StockMovement.variant_id,
                func.coalesce(func.sum(StockMovement.qty_base), 0),
                func.max(StockMovement.created_at),
            )
            .group_by(StockMovement.variant_id)
            .all()
        )
    }

    products = (
        db.query(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.base_unit),
            selectinload(Product.variants),
            selectinload(Product.product_units).selectinload(ProductUnit.unit),
        )
        .order_by(Product.name_en)
        .all()
    )

    rows = []
    for product in products:
        units = [
            {"name_en": pu.unit.name_en, "name_km": pu.unit.name_km, "factor": pu.factor}
            for pu in sorted(product.product_units, key=lambda pu: pu.level)
        ]
        for v in sorted(product.variants, key=lambda v: v.name):
            stock, last_at = totals.get(v.id, (0, None))
            rows.append({
                "variant_id": v.id,
                "variant_name": v.name,
                "variant_sku": v.sku,
                "barcode": v.barcode,
                "variant_active": v.is_active,
                "product_id": product.id,
                "product_name_en": product.name_en,
                "product_name_km": product.name_km,
                "product_sku": product.sku,
                "product_active": product.is_active,
                "category_id": product.category_id,
                "category_name": product.category.name_en if product.category else None,
                "base_unit": product.base_unit.name_en if product.base_unit else None,
                "units": units,
                "cost_usd": str(product.cost_usd),  # per base unit
                "stock_base": stock,
                "min_stock_base": v.min_stock_base,
                "last_movement_at": last_at,
            })

    return rows


@router.get("/movements")
def get_movements(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    variant_id: int | None = Query(None, gt=0),
    type: Literal["purchase", "sale", "return", "adjustment"] | None = None,
    q: str = Query("", max_length=100),
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
):
    query = (
        db.query(StockMovement, ProductVariant, Product, User)
        .join(ProductVariant, ProductVariant.id == StockMovement.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .outerjoin(User, User.id == StockMovement.created_by)
    )

    if variant_id:
        query = query.filter(StockMovement.variant_id == variant_id)
    if type:
        query = query.filter(StockMovement.type == type)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(
            Product.name_en.ilike(like),
            Product.name_km.ilike(like),
            Product.sku.ilike(like),
            ProductVariant.name.ilike(like),
            ProductVariant.sku.ilike(like),
            ProductVariant.barcode.ilike(like),
            StockMovement.note.ilike(like),
        ))
    if date_from:
        query = query.filter(StockMovement.created_at >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(StockMovement.created_at < datetime.combine(date_to + timedelta(days=1), time.min))

    total = query.count()
    rows = (
        query.order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": m.id,
                "created_at": m.created_at,
                "type": m.type,
                "qty_base": m.qty_base,
                "note": m.note,
                "ref_table": m.ref_table,
                "ref_id": m.ref_id,
                "variant_id": v.id,
                "variant_name": v.name,
                "product_id": p.id,
                "product_name_en": p.name_en,
                "user_name": (u.full_name or u.username) if u else None,
            }
            for m, v, p, u in rows
        ],
    }
