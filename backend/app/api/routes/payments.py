
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.payment import Payment
from app.models.customer import Customer
from app.models.sale import Sale
from app.models.user import User

from app.schemas.payment import (
    PaymentCreate,
    PaymentResponse,
)

from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/payments",
    tags=["Payments"],
)


# CREATE PAYMENT
@router.post(
    "/",
    response_model=PaymentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_payment(
    payment_data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("pos.use")),
):
    # Check that payment has a target
    if (
        payment_data.sale_id is None
        and payment_data.customer_id is None
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment must belong to a sale or customer",
        )

    # Validate sale
    if payment_data.sale_id is not None:
        sale = db.query(Sale).filter(
            Sale.id == payment_data.sale_id,
        ).first()

        if not sale:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sale not found",
            )

    # Validate customer
    if payment_data.customer_id is not None:
        customer = db.query(Customer).filter(
            Customer.id == payment_data.customer_id,
            Customer.is_active == True,
        ).first()

        if not customer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Customer not found",
            )

    # Convert payment amount into USD
    if payment_data.currency == "USD":
        amount_usd = payment_data.amount

    else:
        amount_usd = (
            payment_data.amount / payment_data.exchange_rate
        ).quantize(Decimal("0.01"))

    # Create payment
    new_payment = Payment(
        sale_id=payment_data.sale_id,
        customer_id=payment_data.customer_id,
        currency=payment_data.currency,
        amount=payment_data.amount,
        exchange_rate=payment_data.exchange_rate,
        amount_usd=amount_usd,
        method=payment_data.method,
        created_by=current_user.id,
    )

    db.add(new_payment)

    try:
        db.commit()
        db.refresh(new_payment)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create payment",
        )

    return new_payment


# GET ALL PAYMENTS
@router.get(
    "/",
    response_model=list[PaymentResponse],
)
def get_payments(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    payments = (
        db.query(Payment)
        .order_by(Payment.created_at.desc())
        .all()
    )

    return payments


# ------------------------------------------------------------------
# PAYMENTS PAGE: every payment with names, filters and totals
# ------------------------------------------------------------------
@router.get("/list")
def list_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    method: Literal["cash", "aba", "wing", "card"] | None = None,
    currency: Literal["USD", "KHR"] | None = None,
    kind: Literal["sale", "repayment"] | None = None,
    cashier_id: int | None = Query(None, gt=0),
    q: str = Query("", max_length=100),
    include_voided: bool = False,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("payments.view")),
):
    # Customer: the sale's customer, or the customer who repaid
    customer_id = func.coalesce(Sale.customer_id, Payment.customer_id)
    query = (
        db.query(
            Payment,
            Sale.invoice_no,
            Sale.status,
            Customer.name,
            func.coalesce(User.full_name, User.username),
        )
        .outerjoin(Sale, Sale.id == Payment.sale_id)
        .outerjoin(Customer, Customer.id == customer_id)
        .outerjoin(User, User.id == Payment.created_by)
    )
    if not include_voided:
        # money from voided / refunded sales was handed back
        query = query.filter(or_(Payment.sale_id.is_(None), Sale.status == "completed"))
    if method:
        query = query.filter(Payment.method == method)
    if currency:
        query = query.filter(Payment.currency == currency)
    if kind == "sale":
        query = query.filter(Payment.sale_id.is_not(None))
    elif kind == "repayment":
        query = query.filter(Payment.sale_id.is_(None))
    if cashier_id:
        query = query.filter(Payment.created_by == cashier_id)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Sale.invoice_no.ilike(like), Customer.name.ilike(like), Customer.phone.ilike(like)))
    if date_from:
        query = query.filter(Payment.created_at >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Payment.created_at < datetime.combine(date_to + timedelta(days=1), time.min))

    total = query.count()

    # Totals for everything matching (not just this page)
    by_method = [
        {"method": m, "amount_usd": str(Decimal(usd).quantize(Decimal("0.01"))), "count": int(n)}
        for m, usd, n in query.with_entities(
            Payment.method, func.sum(Payment.amount_usd), func.count(Payment.id)
        ).group_by(Payment.method).order_by(func.sum(Payment.amount_usd).desc()).all()
    ]
    # Cash per currency, in that currency (what should be in the drawers)
    cash_by_currency = {
        cur: str(Decimal(amount).quantize(Decimal("0.01")))
        for cur, amount in query.filter(Payment.method == "cash")
        .with_entities(Payment.currency, func.sum(Payment.amount))
        .group_by(Payment.currency)
        .all()
    }
    day = func.date(Payment.created_at)
    by_day_rows = (
        query.with_entities(day, Payment.method, func.sum(Payment.amount_usd))
        .group_by(day, Payment.method)
        .order_by(day.desc())
        .all()
    )
    by_day: dict = {}
    for d, m, usd in by_day_rows:
        row = by_day.setdefault(d.isoformat(), {"date": d.isoformat(), "total_usd": Decimal("0")})
        row[m] = str(Decimal(usd).quantize(Decimal("0.01")))
        row["total_usd"] += Decimal(usd)
    days = [{**r, "total_usd": str(r["total_usd"].quantize(Decimal("0.01")))} for r in by_day.values()][:31]

    rows = (
        query.order_by(Payment.created_at.desc(), Payment.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_usd": str(sum((Decimal(r["amount_usd"]) for r in by_method), Decimal("0")).quantize(Decimal("0.01"))),
            "by_method": by_method,
            "cash_by_currency": cash_by_currency,
            "by_day": days,
        },
        "items": [
            {
                "id": p.id,
                "created_at": p.created_at,
                "kind": "sale" if p.sale_id else "repayment",
                "sale_id": p.sale_id,
                "invoice_no": invoice_no,
                "sale_status": sale_status,
                "customer_id": p.customer_id,
                "customer_name": customer_name,
                "method": p.method,
                "currency": p.currency,
                "amount": str(p.amount),
                "exchange_rate": str(p.exchange_rate),
                "amount_usd": str(p.amount_usd),
                "cashier_name": cashier_name,
            }
            for p, invoice_no, sale_status, customer_name, cashier_name in rows
        ],
    }


# GET PAYMENT BY ID
@router.get(
    "/{payment_id}",
    response_model=PaymentResponse,
)
def get_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    payment = db.query(Payment).filter(
        Payment.id == payment_id,
    ).first()

    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment not found",
        )

    return payment


# GET PAYMENTS BY CUSTOMER
@router.get(
    "/customer/{customer_id}",
    response_model=list[PaymentResponse],
)
def get_customer_payments(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    payments = (
        db.query(Payment)
        .filter(Payment.customer_id == customer_id)
        .order_by(Payment.created_at.desc())
        .all()
    )

    return payments


# GET PAYMENTS BY SALE
@router.get(
    "/sale/{sale_id}",
    response_model=list[PaymentResponse],
)
def get_sale_payments(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sale = db.query(Sale).filter(
        Sale.id == sale_id,
    ).first()

    if not sale:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sale not found",
        )

    payments = (
        db.query(Payment)
        .filter(Payment.sale_id == sale_id)
        .order_by(Payment.created_at.desc())
        .all()
    )

    return payments
