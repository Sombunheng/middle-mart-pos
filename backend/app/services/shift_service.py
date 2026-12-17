"""What should be in a cash drawer at the end of a shift.

Cash in the drawer, per currency:
    opening cash
  + cash payments taken (sales in the shift + debt repayments the cashier took
    while the shift was open)
  - change given back
Voided / refunded sales are left out: their money was handed back.
Money taken or given back while editing an invoice counts in the drawer of
the shift that did the edit (Payment.shift_id / SaleEdit.shift_id).
ABA / Wing / card payments don't go in the drawer; they are reported separately.
"""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from app.models.payment import Payment
from app.models.sale import Sale
from app.models.sale_edit import SaleEdit
from app.models.shift import Shift

CENT = Decimal("0.01")


def shift_summary(db: Session, shift: Shift) -> dict:
    end = shift.closed_at or datetime.now(timezone.utc)

    completed_sale = and_(Sale.shift_id == shift.id, Sale.status == "completed")

    sales_count, sales_total, credit_total = (
        db.query(
            func.count(Sale.id),
            func.coalesce(func.sum(Sale.total_usd), 0),
            func.coalesce(func.sum(Sale.debt_usd), 0),
        )
        .filter(completed_sale)
        .one()
    )
    voided = db.query(func.count(Sale.id)).filter(Sale.shift_id == shift.id, Sale.status != "completed").scalar()

    # Payments from this shift's sales, or repayments this cashier took while it was open
    payment_rows = (
        db.query(
            Payment.method,
            Payment.currency,
            func.coalesce(func.sum(Payment.amount), 0),
            func.coalesce(func.sum(Payment.amount_usd), 0),
            func.count(Payment.id),
            Payment.sale_id.is_(None).label("is_repayment"),
        )
        .outerjoin(Sale, Sale.id == Payment.sale_id)
        .filter(
            or_(
                # sale payments: in the sale's shift, or the shift that took
                # them while editing the invoice
                and_(Sale.status == "completed", func.coalesce(Payment.shift_id, Sale.shift_id) == shift.id),
                and_(
                    Payment.sale_id.is_(None),
                    Payment.created_by == shift.cashier_id,
                    Payment.created_at >= shift.opened_at,
                    Payment.created_at <= end,
                ),
            )
        )
        .group_by(Payment.method, Payment.currency, Payment.sale_id.is_(None))
        .all()
    )

    cash_in = {"USD": Decimal("0"), "KHR": Decimal("0")}
    by_method: dict[str, Decimal] = {}
    repayments_usd = Decimal("0")
    for method, currency, amount, amount_usd, _count, is_repayment in payment_rows:
        if method == "cash":
            cash_in[currency] += Decimal(amount)
        by_method[method] = by_method.get(method, Decimal("0")) + Decimal(amount_usd)
        if is_repayment:
            repayments_usd += Decimal(amount_usd)

    change = dict(
        db.query(Sale.change_currency, func.coalesce(func.sum(Sale.change_amount), 0))
        .filter(completed_sale)
        .group_by(Sale.change_currency)
        .all()
    )
    # plus change given back while editing invoices in this shift
    for currency, amount in (
        db.query(SaleEdit.change_currency, func.coalesce(func.sum(SaleEdit.change_amount), 0))
        .join(Sale, Sale.id == SaleEdit.sale_id)
        .filter(SaleEdit.shift_id == shift.id, Sale.status == "completed")
        .group_by(SaleEdit.change_currency)
        .all()
    ):
        change[currency] = Decimal(change.get(currency, 0)) + Decimal(amount)
    change_usd = Decimal(change.get("USD", 0))
    change_khr = Decimal(change.get("KHR", 0))

    expected_usd = (Decimal(shift.opening_cash_usd) + cash_in["USD"] - change_usd).quantize(CENT)
    expected_khr = (Decimal(shift.opening_cash_khr) + cash_in["KHR"] - change_khr).quantize(CENT)

    def diff(counted, expected):
        return None if counted is None else str((Decimal(counted) - expected).quantize(CENT))

    return {
        "id": shift.id,
        "cashier_id": shift.cashier_id,
        "cashier_name": (shift.cashier.full_name or shift.cashier.username) if shift.cashier else None,
        "opened_at": shift.opened_at,
        "closed_at": shift.closed_at,
        "is_open": shift.closed_at is None,
        "sales_count": int(sales_count),
        "voided_count": int(voided),
        "sales_total_usd": str(Decimal(sales_total).quantize(CENT)),
        "credit_usd": str(Decimal(credit_total).quantize(CENT)),
        "repayments_usd": str(repayments_usd.quantize(CENT)),
        "by_method_usd": {m: str(v.quantize(CENT)) for m, v in sorted(by_method.items())},
        "cash": {
            "USD": {
                "opening": str(Decimal(shift.opening_cash_usd).quantize(CENT)),
                "cash_in": str(cash_in["USD"].quantize(CENT)),
                "change_out": str(change_usd.quantize(CENT)),
                "expected": str(expected_usd),
                "counted": None if shift.closing_cash_usd is None else str(Decimal(shift.closing_cash_usd).quantize(CENT)),
                "difference": diff(shift.closing_cash_usd, expected_usd),
            },
            "KHR": {
                "opening": str(Decimal(shift.opening_cash_khr).quantize(CENT)),
                "cash_in": str(cash_in["KHR"].quantize(CENT)),
                "change_out": str(change_khr.quantize(CENT)),
                "expected": str(expected_khr),
                "counted": None if shift.closing_cash_khr is None else str(Decimal(shift.closing_cash_khr).quantize(CENT)),
                "difference": diff(shift.closing_cash_khr, expected_khr),
            },
        },
    }
