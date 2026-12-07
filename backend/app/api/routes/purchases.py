
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db

from app.models.purchase import Purchase
from app.models.supplier import Supplier
from app.models.purchase_item import PurchaseItem
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.stock_movement import StockMovement
from app.models.unit import Unit
from app.models.user import User

from app.schemas.purchase import (
    PurchaseCreate,
    PurchaseReceive,
    PurchaseResponse,
)

from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/purchases",
    tags=["Purchases"],
)


# CREATE PURCHASE
@router.post(
    "/",
    response_model=PurchaseResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_purchase(
    purchase_data: PurchaseCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    # Check supplier exists
    supplier = db.query(Supplier).filter(
        Supplier.id == purchase_data.supplier_id,
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supplier not found",
        )

    # Create purchase
    new_purchase = Purchase(
        supplier_id=purchase_data.supplier_id,
        total_usd=0,
        created_by=current_user.id,
    )

    db.add(new_purchase)

    try:
        db.commit()
        db.refresh(new_purchase)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create purchase",
        )

    return new_purchase


# GET ALL PURCHASES
@router.get(
    "/",
    response_model=list[PurchaseResponse],
)
def get_purchases(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    purchases = (
        db.query(Purchase)
        .order_by(Purchase.created_at.desc())
        .all()
    )

    return purchases


# GET PURCHASES BY SUPPLIER
@router.get(
    "/supplier/{supplier_id}",
    response_model=list[PurchaseResponse],
)
def get_purchases_by_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id,
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supplier not found",
        )

    purchases = (
        db.query(Purchase)
        .filter(Purchase.supplier_id == supplier_id)
        .order_by(Purchase.created_at.desc())
        .all()
    )

    return purchases


# ------------------------------------------------------------------
# RECEIVE GOODS: purchase + lines + stock movements, all or nothing
# ------------------------------------------------------------------

@router.post(
    "/receive",
    status_code=status.HTTP_201_CREATED,
)
def receive_purchase(
    data: PurchaseReceive,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    supplier = db.get(Supplier, data.supplier_id)
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")

    variant_ids = {i.variant_id for i in data.items}
    unit_ids = {i.product_unit_id for i in data.items}
    variants = {
        v.id: v for v in db.query(ProductVariant).filter(ProductVariant.id.in_(variant_ids)).all()
    }
    product_units = {
        pu.id: pu for pu in db.query(ProductUnit).filter(ProductUnit.id.in_(unit_ids)).all()
    }

    note = (data.note or "").strip()
    purchase = Purchase(supplier_id=supplier.id, total_usd=0, created_by=current_user.id)
    db.add(purchase)
    db.flush()  # get the purchase id

    total = Decimal("0")
    # per product: money spent and base units received (for the new cost price)
    spent = defaultdict(Decimal)
    base_qty = defaultdict(int)

    for n, item in enumerate(data.items, start=1):
        variant = variants.get(item.variant_id)
        pu = product_units.get(item.product_unit_id)
        if not variant:
            db.rollback()
            raise HTTPException(status_code=404, detail=f"Line {n}: flavor not found")
        if not pu or pu.product_id != variant.product_id:
            db.rollback()
            raise HTTPException(status_code=400, detail=f"Line {n}: that unit doesn't belong to this product")

        line_total = item.cost_usd * item.qty
        total += line_total
        spent[variant.product_id] += line_total
        base_qty[variant.product_id] += item.qty * pu.factor

        db.add(PurchaseItem(
            purchase_id=purchase.id,
            variant_id=variant.id,
            unit_id=pu.unit_id,
            qty=item.qty,
            factor=pu.factor,
            cost_usd=item.cost_usd,
        ))
        db.add(StockMovement(
            variant_id=variant.id,
            qty_base=item.qty * pu.factor,
            type="purchase",
            ref_table="purchases",
            ref_id=purchase.id,
            note=f"Purchase #{purchase.id} from {supplier.name}" + (f" — {note}" if note else ""),
            created_by=current_user.id,
        ))

    purchase.total_usd = total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    updated_costs = []
    if data.update_cost:
        for product in db.query(Product).filter(Product.id.in_(spent.keys())).all():
            if base_qty[product.id] > 0:
                new_cost = (spent[product.id] / base_qty[product.id]).quantize(Decimal("0.0001"))
                updated_costs.append({
                    "product_id": product.id,
                    "name_en": product.name_en,
                    "old_cost_usd": str(product.cost_usd),
                    "new_cost_usd": str(new_cost),
                })
                product.cost_usd = new_cost

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Could not save the purchase")

    return {
        "id": purchase.id,
        "total_usd": str(purchase.total_usd),
        "lines": len(data.items),
        "updated_costs": updated_costs,
    }


# PAGED LIST WITH NAMES (Purchases page)
@router.get("/list")
def list_purchases(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    supplier_id: int | None = Query(None, gt=0),
    q: str = Query("", max_length=100),
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.view")),
):
    query = (
        db.query(Purchase, Supplier.name, func.coalesce(User.full_name, User.username))
        .join(Supplier, Supplier.id == Purchase.supplier_id)
        .outerjoin(User, User.id == Purchase.created_by)
    )
    if supplier_id:
        query = query.filter(Purchase.supplier_id == supplier_id)
    if q.strip():
        like = f"%{q.strip()}%"
        # supplier name, or any product / flavor in the purchase
        matching = (
            db.query(PurchaseItem.purchase_id)
            .join(ProductVariant, ProductVariant.id == PurchaseItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .filter(or_(
                Product.name_en.ilike(like),
                Product.name_km.ilike(like),
                Product.sku.ilike(like),
                ProductVariant.name.ilike(like),
                ProductVariant.barcode.ilike(like),
            ))
        )
        conditions = [Supplier.name.ilike(like), Purchase.id.in_(matching)]
        if q.strip().lstrip("#").isdigit():
            conditions.append(Purchase.id == int(q.strip().lstrip("#")))
        query = query.filter(or_(*conditions))
    if date_from:
        query = query.filter(Purchase.created_at >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Purchase.created_at < datetime.combine(date_to + timedelta(days=1), time.min))

    total = query.count()
    total_usd = (
        query.with_entities(func.coalesce(func.sum(Purchase.total_usd), 0)).scalar()
    )
    rows = (
        query.order_by(Purchase.created_at.desc(), Purchase.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    line_counts = dict(
        db.query(PurchaseItem.purchase_id, func.count(PurchaseItem.id))
        .filter(PurchaseItem.purchase_id.in_([p.id for p, _, _ in rows] or [0]))
        .group_by(PurchaseItem.purchase_id)
        .all()
    )

    return {
        "total": total,
        "total_usd": str(total_usd),
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": p.id,
                "created_at": p.created_at,
                "supplier_id": p.supplier_id,
                "supplier_name": supplier_name,
                "created_by_name": user_name,
                "total_usd": str(p.total_usd),
                "lines": line_counts.get(p.id, 0),
            }
            for p, supplier_name, user_name in rows
        ],
    }


# ONE PURCHASE WITH ITS LINES
@router.get("/{purchase_id}/detail")
def get_purchase_detail(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    purchase = db.get(Purchase, purchase_id)
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")

    lines = (
        db.query(PurchaseItem, ProductVariant, Product, Unit)
        .join(ProductVariant, ProductVariant.id == PurchaseItem.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .join(Unit, Unit.id == PurchaseItem.unit_id)
        .filter(PurchaseItem.purchase_id == purchase_id)
        .order_by(PurchaseItem.id)
        .all()
    )
    user = db.get(User, purchase.created_by)

    return {
        "id": purchase.id,
        "created_at": purchase.created_at,
        "supplier": {
            "id": purchase.supplier.id,
            "name": purchase.supplier.name,
            "phone": purchase.supplier.phone,
        },
        "created_by_name": (user.full_name or user.username) if user else None,
        "total_usd": str(purchase.total_usd),
        "items": [
            {
                "id": item.id,
                "product_id": product.id,
                "product_name_en": product.name_en,
                "variant_id": variant.id,
                "variant_name": variant.name,
                "unit_name": unit.name_en,
                "qty": item.qty,
                "factor": item.factor,
                "qty_base": item.qty * item.factor,
                "cost_usd": str(item.cost_usd),
                "line_total_usd": str((item.cost_usd * item.qty).quantize(Decimal("0.01"))),
            }
            for item, variant, product, unit in lines
        ],
    }


# UNDO A PURCHASE entered by mistake: removes it and takes its stock back out.
# Refused when some of that stock has already been sold.
@router.delete("/{purchase_id}")
def undo_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    purchase = db.get(Purchase, purchase_id)
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")

    added = defaultdict(int)
    for item in purchase.items:
        added[item.variant_id] += item.qty * item.factor

    # Lock the flavors, then check there is enough stock to take back
    variants = (
        db.query(ProductVariant)
        .filter(ProductVariant.id.in_(added.keys() or [0]))
        .with_for_update()
        .all()
    )
    stock = dict(
        db.query(StockMovement.variant_id, func.coalesce(func.sum(StockMovement.qty_base), 0))
        .filter(StockMovement.variant_id.in_(added.keys() or [0]))
        .group_by(StockMovement.variant_id)
        .all()
    )
    short = [f"{v.product.name_en} · {v.name}" for v in variants if int(stock.get(v.id, 0)) < added[v.id]]
    if short:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Can't undo: some of this stock is already sold or used ("
            + ", ".join(short)
            + "). Use a stock adjustment on the Inventory page instead.",
        )

    for variant_id, qty in added.items():
        db.add(StockMovement(
            variant_id=variant_id,
            qty_base=-qty,
            type="adjustment",
            note=f"Purchase #{purchase.id} undone",
            created_by=current_user.id,
        ))
    # Keep the original stock-in rows (history), just unlink them from the deleted purchase
    db.query(StockMovement).filter(
        StockMovement.ref_table == "purchases",
        StockMovement.ref_id == purchase.id,
    ).update({StockMovement.ref_id: None, StockMovement.ref_table: None}, synchronize_session=False)

    db.delete(purchase)  # its lines go with it
    db.commit()

    return {"message": f"Purchase #{purchase_id} undone"}


# GET PURCHASE BY ID
@router.get(
    "/{purchase_id}",
    response_model=PurchaseResponse,
)
def get_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    purchase = db.query(Purchase).filter(
        Purchase.id == purchase_id,
    ).first()

    if not purchase:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase not found",
        )

    return purchase
