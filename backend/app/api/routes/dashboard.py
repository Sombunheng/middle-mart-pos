"""
Dashboard numbers in one request.

Only completed sales count (voided / refunded are left out). Profit is an
estimate: sale items don't store their cost, so it uses each product's
current cost price.
"""

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.category import Category
from app.models.customer import Customer
from app.models.customer_ledger import CustomerLedger
from app.models.payment import Payment
from app.models.product import Product
from app.models.product_variant import ProductVariant
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.shift import Shift
from app.models.stock_movement import StockMovement
from app.models.user import User


router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"],
    dependencies=[Depends(get_current_user)],
)

ZERO = Decimal("0")
ALLOWED_DAYS = (7, 30, 90)


def _start(d: date) -> datetime:
    # Naive local midnight; the database session runs in the shop's timezone.
    return datetime.combine(d, time.min)


def _money(value) -> str:
    return str(Decimal(value or 0).quantize(Decimal("0.01")))


def _totals(db: Session, start: datetime, end: datetime) -> dict:
    revenue, invoices = (
        db.query(func.coalesce(func.sum(Sale.total_usd), 0), func.count(Sale.id))
        .filter(Sale.status == "completed", Sale.created_at >= start, Sale.created_at < end)
        .one()
    )
    cost = (
        db.query(func.coalesce(func.sum(SaleItem.qty * SaleItem.factor * Product.cost_usd), 0))
        .select_from(SaleItem)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .filter(Sale.status == "completed", Sale.created_at >= start, Sale.created_at < end)
        .scalar()
    )
    revenue = Decimal(revenue)
    invoices = int(invoices)
    return {
        "revenue_usd": _money(revenue),
        "invoices": invoices,
        "avg_sale_usd": _money(revenue / invoices if invoices else ZERO),
        "profit_usd": _money(revenue - Decimal(cost)),
    }


@router.get("/", dependencies=[Depends(require_permission("dashboard.view"))])
def get_dashboard(
    days: int = Query(7, description="7, 30 or 90"),
    db: Session = Depends(get_db),
):
    # Query values arrive as text, so check the number here (Literal[7, 30, 90]
    # would reject "7" because it doesn't convert text to int).
    if days not in ALLOWED_DAYS:
        raise HTTPException(status_code=422, detail="days must be 7, 30 or 90")

    today = date.today()
    tomorrow = today + timedelta(days=1)
    period_start = today - timedelta(days=days - 1)
    previous_start = period_start - timedelta(days=days)

    completed_in_period = (
        Sale.status == "completed",
        Sale.created_at >= _start(period_start),
        Sale.created_at < _start(tomorrow),
    )

    # ---- Sales per day (every day of the period, zero-filled) ----
    day_col = func.date(Sale.created_at)
    revenue_by_day = {
        d: (Decimal(rev), int(n))
        for d, rev, n in (
            db.query(day_col, func.sum(Sale.total_usd), func.count(Sale.id))
            .filter(*completed_in_period)
            .group_by(day_col)
            .all()
        )
    }
    cost_by_day = dict(
        db.query(day_col, func.sum(SaleItem.qty * SaleItem.factor * Product.cost_usd))
        .select_from(SaleItem)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .filter(*completed_in_period)
        .group_by(day_col)
        .all()
    )
    sales_by_day = []
    for i in range(days):
        d = period_start + timedelta(days=i)
        rev, n = revenue_by_day.get(d, (ZERO, 0))
        sales_by_day.append({
            "date": d.isoformat(),
            "revenue_usd": _money(rev),
            "invoices": n,
            "profit_usd": _money(rev - Decimal(cost_by_day.get(d) or 0)),
        })

    # ---- Money received by payment method (includes debt repayments) ----
    payment_methods = [
        {"method": method, "amount_usd": _money(total), "count": int(n)}
        for method, total, n in (
            db.query(Payment.method, func.sum(Payment.amount_usd), func.count(Payment.id))
            .outerjoin(Sale, Sale.id == Payment.sale_id)
            .filter(Payment.created_at >= _start(period_start), Payment.created_at < _start(tomorrow))
            # leave out money from sales that were voided / refunded later
            .filter(or_(Payment.sale_id.is_(None), Sale.status == "completed"))
            .group_by(Payment.method)
            .order_by(func.sum(Payment.amount_usd).desc())
            .all()
        )
    ]

    # ---- Best sellers ----
    top_products = [
        {
            "product_id": pid,
            "name_en": name_en,
            "name_km": name_km,
            "qty_base": int(qty),
            "revenue_usd": _money(rev),
        }
        for pid, name_en, name_km, qty, rev in (
            db.query(
                Product.id,
                Product.name_en,
                Product.name_km,
                func.sum(SaleItem.qty * SaleItem.factor),
                func.sum(SaleItem.line_total_usd),
            )
            .select_from(SaleItem)
            .join(Sale, Sale.id == SaleItem.sale_id)
            .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .filter(*completed_in_period)
            .group_by(Product.id)
            .order_by(func.sum(SaleItem.line_total_usd).desc())
            .limit(5)
            .all()
        )
    ]

    top_categories = [
        {"category_id": cid, "name_en": name, "revenue_usd": _money(rev)}
        for cid, name, rev in (
            db.query(Category.id, Category.name_en, func.sum(SaleItem.line_total_usd))
            .select_from(SaleItem)
            .join(Sale, Sale.id == SaleItem.sale_id)
            .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .join(Category, Category.id == Product.category_id)
            .filter(*completed_in_period)
            .group_by(Category.id)
            .order_by(func.sum(SaleItem.line_total_usd).desc())
            .limit(6)
            .all()
        )
    ]

    # ---- Latest sales (any status) ----
    recent_sales = [
        {
            "id": s.id,
            "invoice_no": s.invoice_no,
            "created_at": s.created_at,
            "customer_name": customer_name,
            "cashier_name": cashier_name,
            "total_usd": _money(s.total_usd),
            "debt_usd": _money(s.debt_usd),
            "status": s.status,
        }
        for s, customer_name, cashier_name in (
            db.query(Sale, Customer.name, func.coalesce(User.full_name, User.username))
            .outerjoin(Customer, Customer.id == Sale.customer_id)
            .outerjoin(User, User.id == Sale.cashier_id)
            .order_by(Sale.created_at.desc())
            .limit(8)
            .all()
        )
    ]

    # ---- Stock that needs attention (active flavors only) ----
    stock_rows = (
        db.query(
            ProductVariant.id,
            ProductVariant.name,
            ProductVariant.min_stock_base,
            Product.id,
            Product.name_en,
            func.coalesce(func.sum(StockMovement.qty_base), 0),
        )
        .join(Product, Product.id == ProductVariant.product_id)
        .outerjoin(StockMovement, StockMovement.variant_id == ProductVariant.id)
        .filter(ProductVariant.is_active.is_(True), Product.is_active.is_(True))
        .group_by(ProductVariant.id, Product.id)
        .all()
    )
    attention = sorted(
        (
            {
                "variant_id": vid,
                "variant_name": vname,
                "product_id": pid,
                "product_name_en": pname,
                "stock_base": int(stock),
                "min_stock_base": min_stock,
            }
            for vid, vname, min_stock, pid, pname, stock in stock_rows
            if int(stock) <= min_stock
        ),
        key=lambda r: (r["stock_base"] > 0, r["stock_base"] - r["min_stock_base"]),
    )

    # ---- Customer debt ----
    balances = (
        db.query(func.sum(CustomerLedger.amount_usd).label("balance"))
        .group_by(CustomerLedger.customer_id)
        .subquery()
    )
    debt_total, debtors = (
        db.query(func.coalesce(func.sum(balances.c.balance), 0), func.count())
        .filter(balances.c.balance > 0)
        .one()
    )

    return {
        "days": days,
        "today": {
            **_totals(db, _start(today), _start(tomorrow)),
            "previous": _totals(db, _start(today - timedelta(days=1)), _start(today)),
        },
        "period": {
            **_totals(db, _start(period_start), _start(tomorrow)),
            "previous": _totals(db, _start(previous_start), _start(period_start)),
        },
        "sales_by_day": sales_by_day,
        "payment_methods": payment_methods,
        "top_products": top_products,
        "top_categories": top_categories,
        "recent_sales": recent_sales,
        "stock": {
            "low_count": sum(1 for r in attention if r["stock_base"] > 0),
            "out_count": sum(1 for r in attention if r["stock_base"] <= 0),
            "items": attention[:6],
        },
        "debt": {
            "total_usd": _money(debt_total),
            "customers": int(debtors),
        },
        "open_shifts": db.query(func.count(Shift.id)).filter(Shift.closed_at.is_(None)).scalar(),
    }
