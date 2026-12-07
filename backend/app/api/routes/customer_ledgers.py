
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.customer_ledger import CustomerLedger
from app.models.customer import Customer
from app.models.exchange_rate import ExchangeRate
from app.models.payment import Payment
from app.models.sale import Sale
from app.models.user import User
from app.schemas.customer_ledger import (
    CustomerLedgerCreate,
    CustomerLedgerResponse,
    LedgerAdjustmentCreate,
    RepaymentCreate,
)
from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/customer-ledger",
    tags=["Customer Ledger"],
)


CENT = Decimal("0.01")


def _balance(db: Session, customer_id: int) -> Decimal:
    return Decimal(
        db.query(func.coalesce(func.sum(CustomerLedger.amount_usd), 0))
        .filter(CustomerLedger.customer_id == customer_id)
        .scalar()
    )


# ------------------------------------------------------------------
# BALANCES: every customer with what they owe (Customer Ledger page)
# ------------------------------------------------------------------
@router.get("/balances")
def get_balances(
    q: str = Query("", max_length=100),
    status_filter: Literal["owing", "all", "credit", "over_limit"] = Query("owing", alias="status"),
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("ledger.view")),
):
    sums = (
        db.query(
            CustomerLedger.customer_id.label("customer_id"),
            func.sum(CustomerLedger.amount_usd).label("balance"),
            func.max(CustomerLedger.created_at).label("last_at"),
        )
        .group_by(CustomerLedger.customer_id)
        .subquery()
    )
    last_repay = (
        db.query(
            CustomerLedger.customer_id.label("customer_id"),
            func.max(CustomerLedger.created_at).label("last_repayment_at"),
        )
        .filter(CustomerLedger.type == "repayment")
        .group_by(CustomerLedger.customer_id)
        .subquery()
    )

    rows = (
        db.query(Customer, func.coalesce(sums.c.balance, 0), sums.c.last_at, last_repay.c.last_repayment_at)
        .outerjoin(sums, sums.c.customer_id == Customer.id)
        .outerjoin(last_repay, last_repay.c.customer_id == Customer.id)
        .all()
    )

    # Summary over ALL customers (ignores search and filter)
    owing = [(Decimal(c.credit_limit_usd or 0), Decimal(b)) for c, b, _, _ in rows if Decimal(b) > 0]
    summary = {
        "total_owed_usd": str(sum((b for _, b in owing), Decimal("0")).quantize(CENT)),
        "customers_owing": len(owing),
        "over_limit": sum(1 for limit, b in owing if b > limit),
        "customers_in_credit": sum(1 for _, b, _, _ in rows if Decimal(b) < 0),
    }

    needle = q.strip().lower()

    def keep(customer: Customer, balance: Decimal) -> bool:
        if needle and needle not in customer.name.lower() and needle not in (customer.phone or "").lower():
            return False
        if status_filter == "owing":
            return balance > 0
        if status_filter == "credit":
            return balance < 0
        if status_filter == "over_limit":
            return balance > 0 and balance > Decimal(customer.credit_limit_usd or 0)
        return True

    items = [
        {
            "customer_id": c.id,
            "name": c.name,
            "phone": c.phone,
            "is_active": c.is_active,
            "credit_limit_usd": str(c.credit_limit_usd),
            "balance_usd": str(Decimal(balance).quantize(CENT)),
            "last_activity_at": last_at,
            "last_repayment_at": last_repayment_at,
        }
        for c, balance, last_at, last_repayment_at in rows
        if keep(c, Decimal(balance))
    ]
    items.sort(key=lambda r: (-Decimal(r["balance_usd"]), r["name"].lower()))

    return {"items": items, "summary": summary}


# ------------------------------------------------------------------
# STATEMENT: one customer's entries with a running balance
# ------------------------------------------------------------------
@router.get("/customer/{customer_id}/statement")
def get_statement(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    customer = db.get(Customer, customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    rows = (
        db.query(
            CustomerLedger,
            Sale.invoice_no,
            Sale.status,
            Payment.method,
            Payment.currency,
            Payment.amount,
            func.coalesce(User.full_name, User.username),
        )
        .outerjoin(Sale, Sale.id == CustomerLedger.sale_id)
        .outerjoin(Payment, Payment.id == CustomerLedger.payment_id)
        .outerjoin(User, User.id == CustomerLedger.created_by)
        .filter(CustomerLedger.customer_id == customer_id)
        .order_by(CustomerLedger.created_at, CustomerLedger.id)
        .all()
    )

    running = Decimal("0")
    entries = []
    for e, invoice_no, sale_status, method, currency, amount, user_name in rows:
        running += Decimal(e.amount_usd)
        entries.append({
            "id": e.id,
            "created_at": e.created_at,
            "type": e.type,
            "amount_usd": str(e.amount_usd),
            "balance_usd": str(running.quantize(CENT)),
            "note": e.note,
            "sale_id": e.sale_id,
            "invoice_no": invoice_no,
            "sale_status": sale_status,
            "payment_method": method,
            "payment_currency": currency,
            "payment_amount": str(amount) if amount is not None else None,
            "user_name": user_name,
        })
    entries.reverse()  # newest first

    return {
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "phone": customer.phone,
            "address": customer.address,
            "is_active": customer.is_active,
            "credit_limit_usd": str(customer.credit_limit_usd),
        },
        "balance_usd": str(running.quantize(CENT)),
        "entries": entries,
    }


# ------------------------------------------------------------------
# REPAYMENT: payment + ledger entry saved together
# ------------------------------------------------------------------
@router.post("/repayment", status_code=status.HTTP_201_CREATED)
def record_repayment(
    data: RepaymentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("ledger.repayment")),
):
    # Lock the customer so two repayments can't both pass the balance check
    customer = db.query(Customer).filter(Customer.id == data.customer_id).with_for_update().first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    if data.currency == "USD":
        rate = Decimal("1")
        amount_usd = data.amount.quantize(CENT, rounding=ROUND_HALF_UP)
    else:
        # Same rate the POS uses when it receives riel
        latest = (
            db.query(ExchangeRate)
            .filter(ExchangeRate.usd_buy_rate.is_not(None))
            .order_by(ExchangeRate.effective_at.desc(), ExchangeRate.id.desc())
            .first()
        )
        if not latest:
            raise HTTPException(status_code=400, detail="No exchange rate set. Add one before taking riel.")
        rate = Decimal(latest.usd_buy_rate)
        amount_usd = (data.amount / rate).quantize(CENT, rounding=ROUND_HALF_UP)

    if amount_usd <= 0:
        raise HTTPException(status_code=400, detail="The amount is too small.")

    balance = _balance(db, customer.id)
    if amount_usd > balance:
        raise HTTPException(
            status_code=400,
            detail=f"That is more than the customer owes (${balance.quantize(CENT)}).",
        )

    payment = Payment(
        sale_id=None,
        customer_id=customer.id,
        currency=data.currency,
        amount=data.amount,
        exchange_rate=rate,
        amount_usd=amount_usd,
        method=data.method,
        created_by=current_user.id,
    )
    db.add(payment)
    db.flush()

    db.add(CustomerLedger(
        customer_id=customer.id,
        type="repayment",
        amount_usd=-amount_usd,
        payment_id=payment.id,
        note=(data.note or "").strip() or "Debt repayment",
        created_by=current_user.id,
    ))
    db.commit()

    return {
        "payment_id": payment.id,
        "amount_usd": str(amount_usd),
        "rate": str(rate),
        "balance_usd": str((balance - amount_usd).quantize(CENT)),
    }


# ------------------------------------------------------------------
# ADJUSTMENT (admin / manager): correct a balance with a reason
# ------------------------------------------------------------------
@router.post("/adjustment", status_code=status.HTTP_201_CREATED)
def record_adjustment(
    data: LedgerAdjustmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("ledger.adjust")),
):
    if data.amount_usd == 0:
        raise HTTPException(status_code=400, detail="The amount can't be zero.")
    customer = db.get(Customer, data.customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    db.add(CustomerLedger(
        customer_id=customer.id,
        type="adjustment",
        amount_usd=data.amount_usd,
        note=data.note.strip(),
        created_by=current_user.id,
    ))
    db.commit()

    return {"balance_usd": str(_balance(db, customer.id).quantize(CENT))}


# CREATE LEDGER ENTRY
@router.post(
    "/",
    response_model=CustomerLedgerResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_ledger_entry(
    ledger_data: CustomerLedgerCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("ledger.adjust")),
):
    # Check customer exists
    customer = db.query(Customer).filter(
        Customer.id == ledger_data.customer_id,
        Customer.is_active == True,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    # Validate amount sign
    if (
        ledger_data.type == "credit_sale"
        and ledger_data.amount_usd <= 0
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Credit sale amount must be positive",
        )

    if (
        ledger_data.type == "repayment"
        and ledger_data.amount_usd >= 0
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Repayment amount must be negative",
        )

    # Create ledger entry
    new_entry = CustomerLedger(
        customer_id=ledger_data.customer_id,
        type=ledger_data.type,
        amount_usd=ledger_data.amount_usd,
        sale_id=ledger_data.sale_id,
        payment_id=ledger_data.payment_id,
        note=ledger_data.note,
        created_by=current_user.id,
    )

    db.add(new_entry)

    try:
        db.commit()
        db.refresh(new_entry)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create ledger entry",
        )

    return new_entry


# GET ALL LEDGER ENTRIES FOR A CUSTOMER
@router.get(
    "/customer/{customer_id}",
    response_model=list[CustomerLedgerResponse],
)
def get_customer_ledger(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.is_active == True,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    entries = (
        db.query(CustomerLedger)
        .filter(CustomerLedger.customer_id == customer_id)
        .order_by(CustomerLedger.created_at.desc())
        .all()
    )

    return entries


# GET SINGLE LEDGER ENTRY
@router.get(
    "/{ledger_id}",
    response_model=CustomerLedgerResponse,
)
def get_ledger_entry(
    ledger_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    entry = db.query(CustomerLedger).filter(
        CustomerLedger.id == ledger_id,
    ).first()

    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ledger entry not found",
        )

    return entry
