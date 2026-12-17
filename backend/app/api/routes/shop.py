"""
Online shop for customers.

- Customers must sign in before they see products or prices; only the shop's
  name and contact (/shop/info) are public, for the sign-in page.
- Customers can't sign themselves up (that would let anyone flood the system
  with fake accounts). An admin or manager gives a customer an online password
  on the Customers page (customers.py); the customer then signs in here with
  phone + password and gets a customer token, never a staff one.
- An order holds no payment and moves no stock. Staff call the customer,
  then open the order in the POS and take payment there (see sales.py).

Prices are each flavor's normal price (its price group), the same price a
walk-in customer pays. Exact stock numbers are not shown to the public.
"""

from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_customer
from app.api.routes.settings import get_shop_settings
from app.core.database import get_db
from app.core.security import create_customer_token, hash_password, verify_password
from app.models.customer import Customer
from app.models.online_order import OPEN_STATUSES, OnlineOrder, OnlineOrderItem
from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.models.product import Product
from app.services import telegram_service
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.schemas.shop import (
    CustomerLogin,
    CustomerPasswordChange,
    OrderCreate,
)
from app.services.online_order_service import (
    find_customer_by_phone,
    money,
    serialize_order,
    stock_by_variant,
)


router = APIRouter(prefix="/shop", tags=["Online shop"])

# A customer can have at most this many orders waiting at once
MAX_OPEN_ORDERS = 5


# --------------------------------------------------------------------------
# Shop info (public) and catalog (signed-in customers)
# --------------------------------------------------------------------------

@router.get("/info")
def shop_info(db: Session = Depends(get_db)):
    """Public shop name and contact, for the online shop header."""
    s = get_shop_settings(db)
    return {
        "name_en": s.name_en,
        "name_km": s.name_km,
        "address": s.address,
        "phone": s.phone,
        "telegram_url": s.telegram_url,
    }


@router.get("/catalog", dependencies=[Depends(get_current_customer)])
def shop_catalog(db: Session = Depends(get_db)):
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
    stock = stock_by_variant(db)
    allow_negative_stock = get_shop_settings(db).allow_negative_stock

    catalog = []
    for product in products:
        # prices[price_group_id][product_unit_id]
        prices = {
            g.id: {p.product_unit_id: p.price_usd for p in g.prices} for g in product.price_groups
        }
        units = sorted(product.product_units, key=lambda pu: pu.level)

        variants = []
        for v in sorted((v for v in product.variants if v.is_active), key=lambda v: v.name):
            group_prices = prices.get(v.price_group_id, {})
            unit_prices = {
                str(pu.id): str(group_prices[pu.id]) for pu in units if group_prices.get(pu.id) is not None
            }
            if not unit_prices:
                continue  # no price yet: can't be ordered
            variants.append({
                "id": v.id,
                "name": v.name,
                "image_url": v.image_url,
                "in_stock": allow_negative_stock or stock.get(v.id, 0) > 0,
                "prices": unit_prices,
            })
        if not variants:
            continue

        priced_units = {uid for v in variants for uid in v["prices"]}
        catalog.append({
            "id": product.id,
            "name_en": product.name_en,
            "name_km": product.name_km,
            "image_url": product.image_url,
            "category_id": product.category_id,
            "category_name": product.category.name_en if product.category else None,
            "category_name_km": product.category.name_km if product.category else None,
            "units": [
                {
                    "product_unit_id": pu.id,
                    "name_en": pu.unit.name_en,
                    "name_km": pu.unit.name_km,
                    "factor": pu.factor,
                }
                for pu in units
                if str(pu.id) in priced_units
            ],
            "variants": variants,
        })
    return catalog


# --------------------------------------------------------------------------
# Accounts
# --------------------------------------------------------------------------

def _profile(db: Session, customer: Customer) -> dict:
    # Prefill delivery details from the customer's own last order only (not the
    # address staff stored), so signing up never reveals someone's address.
    last = (
        db.query(OnlineOrder)
        .filter(OnlineOrder.customer_id == customer.id, OnlineOrder.fulfillment == "delivery")
        .order_by(OnlineOrder.id.desc())
        .first()
    )
    return {
        "id": customer.id,
        "name": customer.name,
        "phone": customer.phone,
        "last_address": last.address if last else None,
        "last_map_url": last.map_url if last else None,
    }


def _session(db: Session, customer: Customer) -> dict:
    return {
        "access_token": create_customer_token(customer.id),
        "token_type": "bearer",
        "customer": _profile(db, customer),
    }


@router.post("/auth/login")
def login(data: CustomerLogin, db: Session = Depends(get_db)):
    customer = find_customer_by_phone(db, data.phone)
    if (
        customer is None
        or not customer.password_hash
        or not verify_password(data.password, customer.password_hash)
    ):
        raise HTTPException(status_code=401, detail="Wrong phone number or password")
    if not customer.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled. Please contact the shop.")
    return _session(db, customer)


@router.get("/me")
def me(customer: Customer = Depends(get_current_customer), db: Session = Depends(get_db)):
    return _profile(db, customer)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    data: CustomerPasswordChange,
    customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, customer.password_hash):
        raise HTTPException(status_code=400, detail="Current password is wrong")
    customer.password_hash = hash_password(data.new_password)
    db.commit()


# --------------------------------------------------------------------------
# Orders
# --------------------------------------------------------------------------

def _order_query(db: Session):
    return db.query(OnlineOrder).options(
        selectinload(OnlineOrder.sale),
        selectinload(OnlineOrder.items)
        .selectinload(OnlineOrderItem.variant)
        .selectinload(ProductVariant.product),
        selectinload(OnlineOrder.items)
        .selectinload(OnlineOrderItem.product_unit)
        .selectinload(ProductUnit.unit),
    )


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def place_order(
    data: OrderCreate,
    customer: Customer = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    open_orders = (
        db.query(func.count(OnlineOrder.id))
        .filter(OnlineOrder.customer_id == customer.id, OnlineOrder.status.in_(OPEN_STATUSES))
        .scalar()
    )
    if open_orders >= MAX_OPEN_ORDERS:
        raise HTTPException(
            status_code=400,
            detail="You already have several orders waiting. Please wait for the shop to handle them.",
        )

    variant_ids = sorted({i.variant_id for i in data.items})
    variants = {
        v.id: v
        for v in db.query(ProductVariant)
        .options(selectinload(ProductVariant.product))
        .filter(ProductVariant.id.in_(variant_ids))
        .all()
    }
    units = {
        u.id: u
        for u in db.query(ProductUnit).filter(ProductUnit.id.in_({i.product_unit_id for i in data.items})).all()
    }
    stock = stock_by_variant(db, variant_ids)

    lines: dict[tuple[int, int], dict] = {}
    needed: dict[int, int] = {}
    for item in data.items:
        variant = variants.get(item.variant_id)
        if not variant or not variant.is_active or not variant.product.is_active:
            raise HTTPException(status_code=400, detail="An item in your cart is no longer sold. Please remove it.")
        unit = units.get(item.product_unit_id)
        if not unit or unit.product_id != variant.product_id:
            raise HTTPException(status_code=400, detail="An item in your cart is no longer sold. Please remove it.")

        price = (
            db.query(PriceGroupPrice.price_usd)
            .filter(
                PriceGroupPrice.price_group_id == variant.price_group_id,
                PriceGroupPrice.product_unit_id == unit.id,
            )
            .scalar()
        )
        if price is None:
            raise HTTPException(status_code=400, detail="An item in your cart is no longer sold. Please remove it.")

        key = (variant.id, unit.id)
        line = lines.setdefault(key, {"variant": variant, "unit": unit, "qty": 0, "price": Decimal(price)})
        line["qty"] += item.qty
        needed[variant.id] = needed.get(variant.id, 0) + item.qty * unit.factor

    allow_negative_stock = get_shop_settings(db).allow_negative_stock
    for variant_id, qty_base in needed.items():
        if not allow_negative_stock and stock.get(variant_id, 0) < qty_base:
            v = variants[variant_id]
            raise HTTPException(
                status_code=400,
                detail=f"Sorry, not enough stock of {v.product.name_en} - {v.name}. Please lower the quantity.",
            )

    subtotal = Decimal("0.00")
    order = OnlineOrder(
        order_no=f"TMP-{customer.id}-{datetime.now(timezone.utc).timestamp()}",
        customer_id=customer.id,
        status="pending",
        fulfillment=data.fulfillment,
        contact_name=data.contact_name,
        phone=data.phone,
        address=data.address if data.fulfillment == "delivery" else None,
        map_url=data.map_url if data.fulfillment == "delivery" else None,
        note=data.note,
    )
    for line in lines.values():
        total = money(line["price"] * line["qty"])
        subtotal += total
        order.items.append(OnlineOrderItem(
            variant_id=line["variant"].id,
            product_unit_id=line["unit"].id,
            qty=line["qty"],
            unit_price_usd=line["price"],
            line_total_usd=total,
        ))
    order.subtotal_usd = money(subtotal)

    db.add(order)
    db.flush()
    order.order_no = f"WEB-{datetime.now(timezone.utc):%Y%m%d}-{order.id:06d}"
    db.commit()

    items_text = "\n".join(
        f"• {line['variant'].product.name_en} - {line['variant'].name} × {line['qty']} {line['unit'].unit.name_en}"
        for line in lines.values()
    )
    where = (
        f"🚚 Delivery: {order.address or '—'}" + (f"\n📍 {order.map_url}" if order.map_url else "")
        if order.fulfillment == "delivery"
        else "🏪 Pickup at the shop"
    )
    telegram_service.notify(
        f"🛒 New online order {order.order_no}\n"
        f"👤 {order.contact_name} · 📞 {order.phone}\n"
        f"{where}\n\n{items_text}\n\n💵 Total ${order.subtotal_usd}"
        + (f"\n📝 {order.note}" if order.note else "")
        + "\n\nOpen Online Orders in the POS to handle it."
    )

    return serialize_order(_order_query(db).filter(OnlineOrder.id == order.id).one())


@router.get("/orders")
def my_orders(customer: Customer = Depends(get_current_customer), db: Session = Depends(get_db)):
    orders = (
        _order_query(db)
        .filter(OnlineOrder.customer_id == customer.id)
        .order_by(OnlineOrder.created_at.desc())
        .limit(50)
        .all()
    )
    return [serialize_order(o) for o in orders]


def _my_order(db: Session, customer: Customer, order_id: int) -> OnlineOrder:
    order = (
        _order_query(db)
        .filter(OnlineOrder.id == order_id, OnlineOrder.customer_id == customer.id)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.get("/orders/{order_id}")
def my_order(order_id: int, customer: Customer = Depends(get_current_customer), db: Session = Depends(get_db)):
    return serialize_order(_my_order(db, customer, order_id))


@router.post("/orders/{order_id}/cancel")
def cancel_my_order(order_id: int, customer: Customer = Depends(get_current_customer), db: Session = Depends(get_db)):
    order = (
        db.query(OnlineOrder)
        .filter(OnlineOrder.id == order_id, OnlineOrder.customer_id == customer.id)
        .with_for_update()
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status != "pending":
        raise HTTPException(
            status_code=400,
            detail="The shop is already preparing this order. Please call the shop to cancel it.",
        )
    order.status = "cancelled"
    order.cancel_reason = "Cancelled by the customer"
    db.commit()
    telegram_service.notify(f"❌ Order {order.order_no} was cancelled by the customer ({order.contact_name}).")
    return serialize_order(_my_order(db, customer, order_id))
