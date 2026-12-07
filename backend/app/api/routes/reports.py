"""
Reports for owners and managers.

Same rules as the dashboard:
- Only completed sales count as sales (voided / refunded are listed apart).
- Profit is an estimate: sale items don't store their cost, so it uses each
  product's current cost price.
- Dates are the shop's local days; start and end are both included.
"""

from datetime import date, datetime, time, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.database import get_db
from app.models.category import Category
from app.models.customer import Customer
from app.models.customer_ledger import CustomerLedger
from app.models.payment import Payment
from app.models.product import Product
from app.models.product_variant import ProductVariant
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.stock_movement import StockMovement
from app.models.user import User


router = APIRouter(
    prefix="/reports",
    tags=["Reports"],
    dependencies=[Depends(require_permission("reports.view"))],
)

ZERO = Decimal("0")
MAX_DAYS = 366


def _start(d: date) -> datetime:
    # Naive local midnight; the database session runs in the shop's timezone.
    return datetime.combine(d, time.min)


def _money(value) -> str:
    return str(Decimal(value or 0).quantize(Decimal("0.01")))


def _range(start: date, end: date) -> tuple[datetime, datetime]:
    if end < start:
        raise HTTPException(status_code=422, detail="End date must be on or after the start date")
    if (end - start).days + 1 > MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Pick a range of at most {MAX_DAYS} days")
    return _start(start), _start(end + timedelta(days=1))


def _date_params(
    start: date = Query(..., description="First day, YYYY-MM-DD"),
    end: date = Query(..., description="Last day (included), YYYY-MM-DD"),
) -> tuple[date, date]:
    return start, end


def _sale_lines(db: Session, *filters):
    """Query helper: sale items of completed sales, joined to their product."""
    return (
        db.query()
        .select_from(SaleItem)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .filter(Sale.status == "completed", *filters)
    )


QTY = func.sum(SaleItem.qty * SaleItem.factor)
LINE_REVENUE = func.sum(SaleItem.line_total_usd)
LINE_COST = func.sum(SaleItem.qty * SaleItem.factor * Product.cost_usd)


# --------------------------------------------------------------------------
# Sales
# --------------------------------------------------------------------------

@router.get("/sales")
def sales_report(dates: tuple[date, date] = Depends(_date_params), db: Session = Depends(get_db)):
    start, end = dates
    t0, t1 = _range(start, end)
    in_range = (Sale.created_at >= t0, Sale.created_at < t1)
    completed = (Sale.status == "completed", *in_range)

    revenue, invoices, discount, debt, subtotal = (
        db.query(
            func.coalesce(func.sum(Sale.total_usd), 0),
            func.count(Sale.id),
            func.coalesce(func.sum(Sale.discount_usd), 0),
            func.coalesce(func.sum(Sale.debt_usd), 0),
            func.coalesce(func.sum(Sale.subtotal_usd), 0),
        )
        .filter(*completed)
        .one()
    )
    cost = _sale_lines(db, *in_range).with_entities(func.coalesce(LINE_COST, 0)).scalar()
    revenue, cost = Decimal(revenue), Decimal(cost)

    # Voided / refunded sales in the range, for reference
    cancelled = {
        status: {"count": int(n), "total_usd": _money(total)}
        for status, n, total in (
            db.query(Sale.status, func.count(Sale.id), func.sum(Sale.total_usd))
            .filter(Sale.status != "completed", *in_range)
            .group_by(Sale.status)
            .all()
        )
    }

    # ---- Per day, zero-filled ----
    day_col = func.date(Sale.created_at)
    by_day_rev = {
        d: (Decimal(rev), int(n))
        for d, rev, n in db.query(day_col, func.sum(Sale.total_usd), func.count(Sale.id))
        .filter(*completed)
        .group_by(day_col)
        .all()
    }
    by_day_cost = dict(
        _sale_lines(db, *in_range).with_entities(day_col, LINE_COST).group_by(day_col).all()
    )
    by_day = []
    for i in range((end - start).days + 1):
        d = start + timedelta(days=i)
        rev, n = by_day_rev.get(d, (ZERO, 0))
        by_day.append({
            "date": d.isoformat(),
            "invoices": n,
            "revenue_usd": _money(rev),
            "profit_usd": _money(rev - Decimal(by_day_cost.get(d) or 0)),
        })

    # ---- Money received (includes debt repayments) ----
    payments = [
        {
            "method": method,
            "currency": currency,
            "count": int(n),
            "amount": str(Decimal(amount).quantize(Decimal("0.01"))),
            "amount_usd": _money(amount_usd),
        }
        for method, currency, n, amount, amount_usd in (
            db.query(
                Payment.method,
                Payment.currency,
                func.count(Payment.id),
                func.sum(Payment.amount),
                func.sum(Payment.amount_usd),
            )
            .outerjoin(Sale, Sale.id == Payment.sale_id)
            .filter(Payment.created_at >= t0, Payment.created_at < t1)
            .filter(or_(Payment.sale_id.is_(None), Sale.status == "completed"))
            .group_by(Payment.method, Payment.currency)
            .order_by(func.sum(Payment.amount_usd).desc())
            .all()
        )
    ]
    repaid = (
        db.query(func.coalesce(func.sum(Payment.amount_usd), 0))
        .filter(Payment.sale_id.is_(None), Payment.created_at >= t0, Payment.created_at < t1)
        .scalar()
    )

    # ---- Per cashier ----
    by_cashier = [
        {"cashier_id": uid, "name": name, "invoices": int(n), "revenue_usd": _money(rev)}
        for uid, name, n, rev in (
            db.query(
                User.id,
                func.coalesce(User.full_name, User.username),
                func.count(Sale.id),
                func.sum(Sale.total_usd),
            )
            .join(Sale, Sale.cashier_id == User.id)
            .filter(*completed)
            .group_by(User.id)
            .order_by(func.sum(Sale.total_usd).desc())
            .all()
        )
    ]

    # ---- Per category (line totals, before invoice discounts) ----
    by_category = [
        {
            "category_id": cid,
            "name_en": name,
            "qty_base": int(qty),
            "revenue_usd": _money(rev),
            "profit_usd": _money(Decimal(rev) - Decimal(cst)),
        }
        for cid, name, qty, rev, cst in (
            _sale_lines(db, *in_range)
            .join(Category, Category.id == Product.category_id)
            .with_entities(Category.id, Category.name_en, QTY, LINE_REVENUE, LINE_COST)
            .group_by(Category.id)
            .order_by(LINE_REVENUE.desc())
            .all()
        )
    ]

    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "summary": {
            "revenue_usd": _money(revenue),
            "invoices": int(invoices),
            "avg_sale_usd": _money(revenue / invoices if invoices else ZERO),
            "subtotal_usd": _money(subtotal),
            "discount_usd": _money(discount),
            "cost_usd": _money(cost),
            "profit_usd": _money(revenue - cost),
            "credit_given_usd": _money(debt),
            "debt_repaid_usd": _money(repaid),
            "voided": cancelled.get("voided", {"count": 0, "total_usd": "0.00"}),
            "refunded": cancelled.get("refunded", {"count": 0, "total_usd": "0.00"}),
        },
        "by_day": by_day,
        "payments": payments,
        "by_cashier": by_cashier,
        "by_category": by_category,
    }


# --------------------------------------------------------------------------
# Products sold
# --------------------------------------------------------------------------

@router.get("/products")
def products_report(dates: tuple[date, date] = Depends(_date_params), db: Session = Depends(get_db)):
    start, end = dates
    t0, t1 = _range(start, end)

    rows = (
        _sale_lines(db, Sale.created_at >= t0, Sale.created_at < t1)
        .outerjoin(Category, Category.id == Product.category_id)
        .with_entities(
            Product.id,
            Product.sku,
            Product.name_en,
            Product.name_km,
            Category.name_en,
            QTY,
            LINE_REVENUE,
            LINE_COST,
            func.count(func.distinct(Sale.id)),
        )
        .group_by(Product.id, Category.name_en)
        .order_by(LINE_REVENUE.desc())
        .all()
    )

    items = []
    for pid, sku, name_en, name_km, category, qty, rev, cst, n in rows:
        rev, cst = Decimal(rev), Decimal(cst)
        profit = rev - cst
        items.append({
            "product_id": pid,
            "sku": sku,
            "name_en": name_en,
            "name_km": name_km,
            "category": category,
            "invoices": int(n),
            "qty_base": int(qty),
            "revenue_usd": _money(rev),
            "cost_usd": _money(cst),
            "profit_usd": _money(profit),
            "margin_pct": str((profit / rev * 100).quantize(Decimal("0.1"))) if rev else None,
        })

    return {"start": start.isoformat(), "end": end.isoformat(), "items": items}


# --------------------------------------------------------------------------
# Stock on hand (now)
# --------------------------------------------------------------------------

@router.get("/stock")
def stock_report(db: Session = Depends(get_db)):
    rows = (
        db.query(
            ProductVariant.id,
            ProductVariant.name,
            ProductVariant.sku,
            ProductVariant.min_stock_base,
            Product.id,
            Product.name_en,
            Product.cost_usd,
            Category.name_en,
            func.coalesce(func.sum(StockMovement.qty_base), 0),
        )
        .join(Product, Product.id == ProductVariant.product_id)
        .outerjoin(Category, Category.id == Product.category_id)
        .outerjoin(StockMovement, StockMovement.variant_id == ProductVariant.id)
        .filter(ProductVariant.is_active.is_(True), Product.is_active.is_(True))
        .group_by(ProductVariant.id, Product.id, Category.name_en)
        .order_by(Product.name_en, ProductVariant.name)
        .all()
    )

    items = []
    total_value = ZERO
    counts = {"ok": 0, "low": 0, "out": 0}
    for vid, vname, vsku, min_stock, pid, pname, cost, category, stock in rows:
        stock = int(stock)
        value = Decimal(cost or 0) * max(stock, 0)
        total_value += value
        status = "out" if stock <= 0 else "low" if stock <= min_stock else "ok"
        counts[status] += 1
        items.append({
            "variant_id": vid,
            "variant_name": vname,
            "sku": vsku,
            "product_id": pid,
            "product_name_en": pname,
            "category": category,
            "stock_base": stock,
            "min_stock_base": min_stock,
            "cost_usd": _money(cost),
            "value_usd": _money(value),
            "status": status,
        })

    return {
        "summary": {
            "flavors": len(items),
            "value_usd": _money(total_value),
            **{f"{k}_count": v for k, v in counts.items()},
        },
        "items": items,
    }


# --------------------------------------------------------------------------
# Customer debts (now)
# --------------------------------------------------------------------------

@router.get("/debts")
def debts_report(db: Session = Depends(get_db)):
    balance = func.sum(CustomerLedger.amount_usd)
    last_credit = func.max(CustomerLedger.created_at).filter(CustomerLedger.type == "credit_sale")
    last_repayment = func.max(CustomerLedger.created_at).filter(CustomerLedger.type == "repayment")

    rows = (
        db.query(
            Customer.id,
            Customer.name,
            Customer.phone,
            Customer.credit_limit_usd,
            balance,
            last_credit,
            last_repayment,
        )
        .join(CustomerLedger, CustomerLedger.customer_id == Customer.id)
        .group_by(Customer.id)
        .having(balance > 0)
        .order_by(balance.desc())
        .all()
    )

    items = [
        {
            "customer_id": cid,
            "name": name,
            "phone": phone,
            "credit_limit_usd": _money(limit),
            "balance_usd": _money(bal),
            "over_limit": bool(limit) and Decimal(bal) > Decimal(limit),
            "last_credit_at": lc,
            "last_repayment_at": lr,
        }
        for cid, name, phone, limit, bal, lc, lr in rows
    ]
    return {
        "summary": {
            "customers": len(items),
            "total_usd": _money(sum((Decimal(i["balance_usd"]) for i in items), ZERO)),
            "over_limit": sum(1 for i in items if i["over_limit"]),
        },
        "items": items,
    }
