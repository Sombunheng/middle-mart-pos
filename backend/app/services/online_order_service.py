"""Helpers shared by the online shop (customers) and the Online Orders page (staff)."""

from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.online_order import OnlineOrder
from app.models.stock_movement import StockMovement


CENT = Decimal("0.01")


def money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def find_customer_by_phone(db: Session, phone: str, exclude_id: int | None = None) -> Customer | None:
    """Customer whose phone matches, however staff typed it (spaces, dashes,
    +855). `phone` must already be normalized (see schemas.shop.normalize_phone).
    Customers with an online account come first."""
    digits = func.regexp_replace(Customer.phone, "[^0-9]", "", "g")
    query = db.query(Customer).filter(digits.in_([phone, "855" + phone[1:]]))
    if exclude_id is not None:
        query = query.filter(Customer.id != exclude_id)
    return query.order_by(Customer.password_hash.is_(None), Customer.id).first()


def stock_by_variant(db: Session, variant_ids: list[int] | None = None) -> dict[int, int]:
    query = db.query(StockMovement.variant_id, func.coalesce(func.sum(StockMovement.qty_base), 0))
    if variant_ids is not None:
        query = query.filter(StockMovement.variant_id.in_(variant_ids))
    return {vid: int(qty) for vid, qty in query.group_by(StockMovement.variant_id).all()}


def serialize_order(order: OnlineOrder, for_staff: bool = False) -> dict:
    items = []
    for item in order.items:
        variant = item.variant
        product = variant.product
        unit = item.product_unit.unit
        items.append({
            "id": item.id,
            "variant_id": item.variant_id,
            "product_unit_id": item.product_unit_id,
            "product_id": product.id,
            "product_name_en": product.name_en,
            "product_name_km": product.name_km,
            "variant_name": variant.name,
            "unit_name_en": unit.name_en,
            "unit_name_km": unit.name_km,
            "image_url": variant.image_url or product.image_url,
            "qty": item.qty,
            "unit_price_usd": str(money(item.unit_price_usd)),
            "line_total_usd": str(money(item.line_total_usd)),
        })

    data = {
        "id": order.id,
        "order_no": order.order_no,
        "status": order.status,
        "fulfillment": order.fulfillment,
        "contact_name": order.contact_name,
        "phone": order.phone,
        "address": order.address,
        "map_url": order.map_url,
        "note": order.note,
        "subtotal_usd": str(money(order.subtotal_usd)),
        "cancel_reason": order.cancel_reason,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
        "items": items,
        # What the customer actually paid, once the order became a sale
        "final_total_usd": (
            str(money(order.sale.total_usd)) if order.sale and order.sale.status == "completed" else None
        ),
    }
    if for_staff:
        data.update({
            "customer_id": order.customer_id,
            "customer_name": order.customer.name if order.customer else None,
            "sale_id": order.sale_id,
            "invoice_no": order.sale.invoice_no if order.sale else None,
        })
    return data
