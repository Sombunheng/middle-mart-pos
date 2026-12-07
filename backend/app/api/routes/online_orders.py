"""
Online orders, for staff.

Flow: pending -> confirmed (staff called the customer) -> ready (packed /
out for delivery) -> completed. "Completed" is only reached by taking
payment in the POS with the order loaded (POST /sales/ with
online_order_id), so every finished order is a normal sale with stock,
payments and credit handled the usual way. Open orders can be cancelled.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.online_order import ORDER_STATUSES, OnlineOrder, OnlineOrderItem
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.schemas.shop import OrderStatusChange
from app.services.online_order_service import serialize_order


router = APIRouter(
    prefix="/online-orders",
    tags=["Online orders"],
    dependencies=[Depends(get_current_user)],
)

# Which status each status may move to (by staff)
NEXT = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"ready", "cancelled"},
    "ready": {"cancelled"},
}


def _query(db: Session):
    return db.query(OnlineOrder).options(
        selectinload(OnlineOrder.customer),
        selectinload(OnlineOrder.sale),
        selectinload(OnlineOrder.items)
        .selectinload(OnlineOrderItem.variant)
        .selectinload(ProductVariant.product),
        selectinload(OnlineOrder.items)
        .selectinload(OnlineOrderItem.product_unit)
        .selectinload(ProductUnit.unit),
    )


@router.get("/counts")
def order_counts(db: Session = Depends(get_db)):
    """Orders per status (for the sidebar badge and the filter tabs)."""
    counts = dict(db.query(OnlineOrder.status, func.count(OnlineOrder.id)).group_by(OnlineOrder.status).all())
    return {s: int(counts.get(s, 0)) for s in ORDER_STATUSES}


@router.get("/")
def list_orders(
    status: str | None = Query(None, description="pending, confirmed, ready, completed, cancelled or open"),
    q: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = _query(db)
    if status == "open":
        query = query.filter(OnlineOrder.status.in_(("pending", "confirmed", "ready")))
    elif status:
        if status not in ORDER_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        query = query.filter(OnlineOrder.status == status)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                OnlineOrder.order_no.ilike(like),
                OnlineOrder.contact_name.ilike(like),
                OnlineOrder.phone.ilike(like),
            )
        )

    total = query.order_by(None).count()
    orders = (
        query.order_by(OnlineOrder.created_at.desc(), OnlineOrder.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "items": [serialize_order(o, for_staff=True) for o in orders],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/{order_id}")
def get_order(order_id: int, db: Session = Depends(get_db)):
    order = _query(db).filter(OnlineOrder.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return serialize_order(order, for_staff=True)


@router.post("/{order_id}/status")
def change_status(
    order_id: int,
    data: OrderStatusChange,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("online_orders.manage")),
):
    order = db.query(OnlineOrder).filter(OnlineOrder.id == order_id).with_for_update().first()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if data.status not in NEXT.get(order.status, set()):
        raise HTTPException(status_code=400, detail=f"A {order.status} order can't be marked {data.status}.")

    reason = (data.reason or "").strip()
    if data.status == "cancelled":
        if not reason:
            raise HTTPException(status_code=422, detail="Give a reason for cancelling (the customer sees it).")
        order.cancel_reason = reason

    order.status = data.status
    order.handled_by = current_user.id
    order.updated_at = datetime.now(timezone.utc)
    db.commit()
    return get_order(order_id, db)
