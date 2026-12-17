
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, or_


from app.core.database import get_db
from app.api.deps import get_current_user, require_permission
from app.core.permissions import has_permission

from app.models.sale import Sale

from app.schemas.sale import (
    SaleEditRequest,
    SaleCreate,
    SaleResponse,
    SaleStatusUpdate,
    SaleVoid,
)
from app.models.customer import Customer
from app.models.product import Product
from app.models.unit import Unit
from app.models.user import User
from app.models.price_group_price import PriceGroupPrice
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.sale_item import SaleItem
from app.models.sale_edit import SaleEdit
from app.models.shift import Shift
from app.models.stock_movement import StockMovement
from app.models.payment import Payment
from app.models.customer_ledger import CustomerLedger
from app.models.exchange_rate import ExchangeRate
from app.models.online_order import OPEN_STATUSES, OnlineOrder
from app.api.routes.settings import get_shop_settings


router = APIRouter(
    prefix="/sales",
    tags=["Sales"],
)


CENT = Decimal("0.01")
WHOLE_RIEL = Decimal("1")


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


# CREATE SALE
def _price_items(db: Session, items, variants: dict) -> tuple[list[dict], dict[int, int], Decimal]:
    """Check each line's selling unit and work out its price (custom or from
    the price group). Returns the lines, base units per flavor, and subtotal."""
    validated_items = []
    stock_deductions = {}
    subtotal = Decimal("0.00")

    for item in items:
        variant = variants[item.variant_id]

        product_unit = (
            db.query(ProductUnit)
            .filter(ProductUnit.id == item.product_unit_id)
            .first()
        )

        if not product_unit:
            raise HTTPException(
                status_code=404,
                detail=f"Product unit {item.product_unit_id} not found",
            )

        if product_unit.product_id != variant.product_id:
            raise HTTPException(
                status_code=400,
                detail="Selected selling unit does not belong to this product",
            )

        if item.unit_price_usd is not None:
            # Cashier entered a custom price for this line.
            unit_price = Decimal(item.unit_price_usd)

        else:
            if not variant.price_group_id:
                raise HTTPException(
                    status_code=400,
                    detail=f"Product variant {variant.id} has no price group",
                )

            price_record = (
                db.query(PriceGroupPrice)
                .filter(
                    PriceGroupPrice.price_group_id == variant.price_group_id,
                    PriceGroupPrice.product_unit_id == product_unit.id,
                )
                .first()
            )

            if not price_record:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"No selling price configured for variant "
                        f"{variant.id} and product unit {product_unit.id}"
                    ),
                )

            unit_price = Decimal(price_record.price_usd)
        factor = product_unit.factor

        gross = money(
            Decimal(item.qty) * unit_price
        )

        if item.discount_usd > gross:
            raise HTTPException(
                status_code=400,
                detail=f"Item discount exceeds its price for variant {variant.id}",
            )

        line_total = money(
            gross - item.discount_usd
        )

        subtotal += line_total

        validated_items.append({
            "variant_id": variant.id,
            "unit_id": product_unit.unit_id,
            "qty": item.qty,
            "factor": factor,
            "unit_price_usd": unit_price,
            "discount_usd": item.discount_usd,
            "line_total_usd": line_total,
        })

        stock_deductions[variant.id] = (
            stock_deductions.get(variant.id, 0)
            + item.qty * factor
        )

    return validated_items, stock_deductions, subtotal


@router.post(
    "/",
    response_model=SaleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_sale(
    sale_data: SaleCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("pos.use")),
):
    # Selling at a custom price needs its own permission.
    if any(item.unit_price_usd is not None for item in sale_data.items):
        if not has_permission(current_user, "pos.edit_price"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have permission to change the selling price.",
            )

    try:
        # ------------------------------------------------
        # 1. Get the latest complete exchange rates
        # ------------------------------------------------

        current_rate = (
            db.query(ExchangeRate)
            .filter(
                ExchangeRate.usd_buy_rate.is_not(None),
                ExchangeRate.usd_sell_rate.is_not(None),
            )
            .order_by(
                ExchangeRate.effective_at.desc(),
                ExchangeRate.id.desc(),
            )
            .first()
        )

        if current_rate is None:
            raise HTTPException(
                status_code=400,
                detail="No valid exchange rate found.",
            )

        usd_buy_rate = Decimal(current_rate.usd_buy_rate)
        usd_sell_rate = Decimal(current_rate.usd_sell_rate)

        # ------------------------------------------------
        # 1b. Online order being completed (if any)
        # ------------------------------------------------

        online_order = None
        if sale_data.online_order_id is not None:
            online_order = (
                db.query(OnlineOrder)
                .filter(OnlineOrder.id == sale_data.online_order_id)
                .with_for_update()
                .first()
            )
            if online_order is None:
                raise HTTPException(status_code=404, detail="Online order not found")
            if online_order.status not in OPEN_STATUSES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Online order {online_order.order_no} is already {online_order.status}.",
                )
            if sale_data.customer_id is None:
                sale_data.customer_id = online_order.customer_id
            elif sale_data.customer_id != online_order.customer_id:
                raise HTTPException(
                    status_code=400,
                    detail="The customer must be the one who placed the online order.",
                )

        # ------------------------------------------------
        # 2. Lock all involved variants in stable order
        # ------------------------------------------------

        variant_ids = sorted({
            item.variant_id for item in sale_data.items
        })

        variants = {}

        for variant_id in variant_ids:
            variant = (
                db.query(ProductVariant)
                .filter(ProductVariant.id == variant_id)
                .with_for_update()
                .first()
            )

            if not variant:
                raise HTTPException(
                    status_code=404,
                    detail=f"Product variant {variant_id} not found",
                )

            if not variant.is_active:
                raise HTTPException(
                    status_code=400,
                    detail=f"Product variant {variant_id} is inactive",
                )

            variants[variant_id] = variant

        # ------------------------------------------------
        # 3. Validate units and retrieve prices
        # ------------------------------------------------

        validated_items, stock_deductions, subtotal = _price_items(db, sale_data.items, variants)

        # ------------------------------------------------
        # 4. Calculate sale totals
        # ------------------------------------------------

        subtotal = money(subtotal)

        if sale_data.discount_usd > subtotal:
            raise HTTPException(
                status_code=400,
                detail="Sale discount cannot exceed subtotal",
            )

        total = money(
            subtotal - sale_data.discount_usd
        )

        # ------------------------------------------------
        # 5. Calculate mixed-currency payments
        # ------------------------------------------------

        cash_total_usd = Decimal("0.00")
        digital_total_usd = Decimal("0.00")

        payment_records = []

        for payment_data in sale_data.payments:

            if payment_data.currency == "USD":
                payment_rate = Decimal("1.00")
                amount_usd = money(payment_data.amount)

            else:
                payment_rate = usd_buy_rate
                amount_usd = money(
                    payment_data.amount / usd_buy_rate
                )

            if amount_usd <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="Payment amount is too small.",
                )

            if payment_data.method == "cash":
                cash_total_usd += amount_usd
            else:
                digital_total_usd += amount_usd

            payment_records.append({
                "currency": payment_data.currency,
                "amount": payment_data.amount,
                "exchange_rate": payment_rate,
                "amount_usd": amount_usd,
                "method": payment_data.method,
            })

        cash_total_usd = money(cash_total_usd)
        digital_total_usd = money(digital_total_usd)

        # Digital payments cannot exceed the invoice total.
        if digital_total_usd > total:
            raise HTTPException(
                status_code=400,
                detail="Digital payments cannot exceed the invoice total.",
            )

        total_received_usd = money(
            cash_total_usd + digital_total_usd
        )

        paid_usd = min(total_received_usd, total)
        debt_usd = money(total - paid_usd)

        # Calculate change.
        change_usd = money(
            max(
                total_received_usd - total,
                Decimal("0.00"),
            )
        )

        # Only cash payments can fund change.
        if change_usd > cash_total_usd:
            raise HTTPException(
                status_code=400,
                detail="Insufficient cash to provide change.",
            )

        # Convert change into the currency selected by cashier.
        if sale_data.change_currency == "USD":
            change_amount = change_usd

        else:
            change_amount = (
                change_usd * usd_sell_rate
            ).quantize(
                WHOLE_RIEL,
                rounding=ROUND_HALF_UP,
            )

        # Require a customer when there is outstanding debt.
        if debt_usd > 0 and sale_data.customer_id is None:
            raise HTTPException(
                status_code=400,
                detail="A customer is required when the sale has outstanding debt.",
            )

        # ------------------------------------------------
        # 6. Check available stock (skipped when the admin allows
        #    selling out-of-stock items)
        # ------------------------------------------------

        allow_negative_stock = get_shop_settings(db).allow_negative_stock

        for variant_id, qty_to_deduct in stock_deductions.items():

            if allow_negative_stock:
                break

            current_stock = (
                db.query(
                    func.coalesce(
                        func.sum(StockMovement.qty_base),
                        0,
                    )
                )
                .filter(
                    StockMovement.variant_id == variant_id
                )
                .scalar()
            )

            if current_stock < qty_to_deduct:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Insufficient stock for variant {variant_id}. "
                        f"Available: {current_stock}, "
                        f"Required: {qty_to_deduct}"
                    ),
                )

        # ------------------------------------------------
        # 7. Create sale header
        # ------------------------------------------------

        # Auto-generated invoices get a temporary unique value first;
        # the final number uses the sale id, so it can never collide.
        auto_invoice = not sale_data.invoice_no

        new_sale = Sale(
            invoice_no=sale_data.invoice_no or f"TMP-{uuid4().hex[:20]}",
            cashier_id=current_user.id,
            shift_id=sale_data.shift_id,
            customer_id=sale_data.customer_id,
            sale_type=sale_data.sale_type,

            subtotal_usd=subtotal,
            discount_usd=sale_data.discount_usd,
            total_usd=total,

            # Legacy exchange rate
            exchange_rate=usd_buy_rate,

            # Save rates used for this invoice
            usd_buy_rate=usd_buy_rate,
            usd_sell_rate=usd_sell_rate,

            paid_usd=paid_usd,
            debt_usd=debt_usd,

            change_currency=sale_data.change_currency,
            change_amount=change_amount,

            status="completed",
        )

        db.add(new_sale)
        db.flush()

        if auto_invoice:
            today = datetime.now(timezone.utc).strftime("%Y%m%d")
            new_sale.invoice_no = f"INV-{today}-{new_sale.id:06d}"

        # ------------------------------------------------
        # 8. Create payment records
        # ------------------------------------------------

        for payment_data in payment_records:

            new_payment = Payment(
                sale_id=new_sale.id,
                customer_id=None,

                currency=payment_data["currency"],
                amount=payment_data["amount"],
                exchange_rate=payment_data["exchange_rate"],
                amount_usd=payment_data["amount_usd"],

                method=payment_data["method"],
                created_by=current_user.id,
            )

            db.add(new_payment)

        # ------------------------------------------------
        # 9. Create customer debt ledger entry
        # ------------------------------------------------

        if debt_usd > 0:

            new_ledger = CustomerLedger(
                customer_id=sale_data.customer_id,
                type="credit_sale",
                amount_usd=debt_usd,

                sale_id=new_sale.id,
                payment_id=None,

                note=f"Credit sale: {new_sale.invoice_no}",
                created_by=current_user.id,
            )

            db.add(new_ledger)

        # ------------------------------------------------
        # 10. Create sale items
        # ------------------------------------------------

        for item in validated_items:

            sale_item = SaleItem(
                sale_id=new_sale.id,
                variant_id=item["variant_id"],
                unit_id=item["unit_id"],
                qty=item["qty"],
                factor=item["factor"],
                unit_price_usd=item["unit_price_usd"],
                discount_usd=item["discount_usd"],
                line_total_usd=item["line_total_usd"],
            )

            db.add(sale_item)

        # ------------------------------------------------
        # 11. Create stock movements
        # ------------------------------------------------

        for variant_id, qty_to_deduct in stock_deductions.items():

            movement = StockMovement(
                variant_id=variant_id,
                qty_base=-qty_to_deduct,
                type="sale",
                ref_table="sales",
                ref_id=new_sale.id,
                note=f"Sale invoice {new_sale.invoice_no}",
                created_by=current_user.id,
            )

            db.add(movement)

        if online_order is not None:
            online_order.status = "completed"
            online_order.sale_id = new_sale.id
            online_order.handled_by = current_user.id

        # ------------------------------------------------
        # 12. Commit everything together
        # ------------------------------------------------

        db.commit()
        db.refresh(new_sale)

        return new_sale

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Could not create sale. Check invoice number and related records.",
        )

    except Exception:
        db.rollback()
        raise



# GET ALL SALES
@router.get(
    "/",
    response_model=list[SaleResponse],
)
def get_sales(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):

    sales = (
        db.query(Sale)
        .order_by(Sale.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return sales


# ------------------------------------------------------------------
# VOID / REFUND: undo what a completed sale did
# ------------------------------------------------------------------

def _sale_debts(db: Session, sale_id: int) -> dict[int, Decimal]:
    """What each customer still owes for this sale in the ledger (credit sale
    plus any changes from edits). Repayments are not tied to a sale."""
    return {
        customer_id: Decimal(total)
        for customer_id, total in db.query(CustomerLedger.customer_id, func.sum(CustomerLedger.amount_usd))
        .filter(CustomerLedger.sale_id == sale_id, CustomerLedger.payment_id.is_(None))
        .group_by(CustomerLedger.customer_id)
        .all()
    }


def _sale_stock_out(db: Session, sale_id: int) -> dict[int, int]:
    """Base units each flavor is still down because of this sale."""
    return {
        variant_id: -int(qty)
        for variant_id, qty in db.query(StockMovement.variant_id, func.sum(StockMovement.qty_base))
        .filter(
            StockMovement.ref_table == "sales",
            StockMovement.ref_id == sale_id,
            StockMovement.type.in_(("sale", "return")),
        )
        .group_by(StockMovement.variant_id)
        .all()
    }


def _reverse_sale(db: Session, sale: Sale, new_status: str, reason: str, user_id: int) -> None:
    """Mark the sale voided/refunded, put its stock back and cancel its credit.

    Money paid at the till is NOT recorded as going back out (payments can't
    be negative); hand it back to the customer yourself. Reports leave out
    payments of sales that are no longer completed.
    """
    if sale.status != "completed":
        raise HTTPException(status_code=400, detail="Only completed sales can be voided or refunded")

    label = "Voided" if new_status == "voided" else "Refunded"
    reason = reason.strip()

    # Stock back in: one movement per flavor for what is still out
    # (the sale's movements, plus any made when the invoice was edited)
    sold = (
        db.query(StockMovement.variant_id, func.sum(StockMovement.qty_base))
        .filter(
            StockMovement.ref_table == "sales",
            StockMovement.ref_id == sale.id,
            StockMovement.type.in_(("sale", "return")),
        )
        .group_by(StockMovement.variant_id)
        .all()
    )
    for variant_id, qty in sold:
        if qty and qty < 0:
            db.add(StockMovement(
                variant_id=variant_id,
                qty_base=-int(qty),
                type="return",
                ref_table="sales",
                ref_id=sale.id,
                note=f"{label} invoice {sale.invoice_no}: {reason}",
                created_by=user_id,
            ))

    # Cancel the debt this sale still holds, per customer (an edit may have
    # changed the amount or the customer)
    for customer_id, credit in _sale_debts(db, sale.id).items():
        if credit > 0:
            db.add(CustomerLedger(
                customer_id=customer_id,
                type="adjustment",
                amount_usd=-credit,
                sale_id=sale.id,
                note=f"{label} invoice {sale.invoice_no}: {reason}",
                created_by=user_id,
            ))

    sale.status = new_status

    # A voided sale never happened: put its online order back in the queue.
    # (A refund keeps the order completed: it was delivered, then returned.)
    if new_status == "voided":
        order = db.query(OnlineOrder).filter(OnlineOrder.sale_id == sale.id).with_for_update().first()
        if order is not None:
            order.status = "ready"
            order.sale_id = None


@router.post("/{sale_id}/edit")
def edit_sale(
    sale_id: int,
    data: SaleEditRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("sales.void")),
):
    """Change a sold invoice in place: same invoice number, new items and totals.

    - Stock moves only by the difference (a "sale" or "return" movement per flavor).
    - The customer's debt changes only by the difference (one ledger adjustment).
    - Money already paid still counts. Extra money taken now, or change given
      back now, goes in the editor's shift drawer.
    - Every edit is kept in sale_edits (who, when, before/after).
    """
    try:
        sale = db.query(Sale).filter(Sale.id == sale_id).with_for_update().first()
        if not sale:
            raise HTTPException(status_code=404, detail="Sale not found")
        if sale.status != "completed":
            raise HTTPException(status_code=400, detail=f"Invoice {sale.invoice_no} is {sale.status} and can't be edited.")

        shift = db.get(Shift, data.shift_id)
        if not shift or shift.closed_at is not None or shift.cashier_id != current_user.id:
            raise HTTPException(status_code=400, detail="Open your own shift in the POS before editing an invoice.")
        if data.customer_id is not None and not db.get(Customer, data.customer_id):
            raise HTTPException(status_code=404, detail="Customer not found")

        rate = (
            db.query(ExchangeRate)
            .filter(ExchangeRate.usd_buy_rate.is_not(None), ExchangeRate.usd_sell_rate.is_not(None))
            .order_by(ExchangeRate.effective_at.desc(), ExchangeRate.id.desc())
            .first()
        )
        if rate is None:
            raise HTTPException(status_code=400, detail="No valid exchange rate found.")
        usd_buy_rate = Decimal(rate.usd_buy_rate)
        usd_sell_rate = Decimal(rate.usd_sell_rate)

        # What the invoice looked like before
        old_items = (
            db.query(SaleItem, ProductVariant, Product, Unit)
            .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
            .join(Product, Product.id == ProductVariant.product_id)
            .join(Unit, Unit.id == SaleItem.unit_id)
            .filter(SaleItem.sale_id == sale.id)
            .order_by(SaleItem.id)
            .all()
        )
        old_prices = {(i.variant_id, i.unit_id): Decimal(i.unit_price_usd) for i, _, _, _ in old_items}
        old_out = _sale_stock_out(db, sale.id)

        # Lock every flavor involved (before and after), in a stable order
        variants = {}
        for variant_id in sorted({i.variant_id for i in data.items} | set(old_out)):
            variant = db.query(ProductVariant).filter(ProductVariant.id == variant_id).with_for_update().first()
            if not variant:
                raise HTTPException(status_code=404, detail=f"Product variant {variant_id} not found")
            variants[variant_id] = variant
        for item in data.items:
            if not variants[item.variant_id].is_active:
                raise HTTPException(status_code=400, detail=f"Product variant {item.variant_id} is inactive")

        validated_items, new_out, subtotal = _price_items(db, data.items, variants)

        # A changed price needs its own permission; keeping the invoice's price doesn't
        if not has_permission(current_user, "pos.edit_price"):
            for item, line in zip(data.items, validated_items):
                if item.unit_price_usd is not None and old_prices.get((line["variant_id"], line["unit_id"])) != line["unit_price_usd"]:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You don't have permission to change the selling price.",
                    )

        subtotal = money(subtotal)
        if data.discount_usd > subtotal:
            raise HTTPException(status_code=400, detail="Sale discount cannot exceed subtotal")
        total = money(subtotal - data.discount_usd)

        # ---- Money: what was paid before still counts ----
        paid_before = money(sale.paid_usd)
        cash_now = Decimal("0.00")
        digital_now = Decimal("0.00")
        new_payments = []
        for p in data.payments:
            payment_rate = Decimal("1.00") if p.currency == "USD" else usd_buy_rate
            amount_usd = money(p.amount if p.currency == "USD" else p.amount / usd_buy_rate)
            if amount_usd <= 0:
                raise HTTPException(status_code=400, detail="Payment amount is too small.")
            if p.method == "cash":
                cash_now += amount_usd
            else:
                digital_now += amount_usd
            new_payments.append((p, payment_rate, amount_usd))

        if digital_now > max(total - paid_before, Decimal("0.00")):
            raise HTTPException(status_code=400, detail="Digital payments cannot be more than what is still to pay.")

        received = money(paid_before + cash_now + digital_now)
        paid_usd = min(received, total)
        debt_usd = money(total - paid_usd)
        change_usd = money(max(received - total, Decimal("0.00")))
        # Change comes from cash taken now, or from what was paid before
        if change_usd > cash_now + paid_before:
            raise HTTPException(status_code=400, detail="Insufficient cash to provide change.")
        change_amount = (
            change_usd if data.change_currency == "USD"
            else (change_usd * usd_sell_rate).quantize(WHOLE_RIEL, rounding=ROUND_HALF_UP)
        )
        if debt_usd > 0 and data.customer_id is None:
            raise HTTPException(status_code=400, detail="A customer is required when the sale has outstanding debt.")

        # ---- Stock: move only the difference ----
        allow_negative_stock = get_shop_settings(db).allow_negative_stock
        note = f"Edited invoice {sale.invoice_no}"
        for variant_id in sorted(set(old_out) | set(new_out)):
            delta = new_out.get(variant_id, 0) - old_out.get(variant_id, 0)
            if delta == 0:
                continue
            if delta > 0 and not allow_negative_stock:
                current_stock = (
                    db.query(func.coalesce(func.sum(StockMovement.qty_base), 0))
                    .filter(StockMovement.variant_id == variant_id)
                    .scalar()
                )
                if current_stock < delta:
                    v = variants[variant_id]
                    raise HTTPException(
                        status_code=400,
                        detail=f"Not enough stock of {v.product.name_en} - {v.name}: {current_stock} left, {delta} more needed.",
                    )
            db.add(StockMovement(
                variant_id=variant_id,
                qty_base=-delta,
                type="sale" if delta > 0 else "return",
                ref_table="sales",
                ref_id=sale.id,
                note=note,
                created_by=current_user.id,
            ))

        # ---- Customer debt: change only by the difference ----
        owed = _sale_debts(db, sale.id)
        target = {data.customer_id: debt_usd} if data.customer_id and debt_usd > 0 else {}
        for customer_id in set(owed) | set(target):
            diff = money(target.get(customer_id, Decimal("0")) - owed.get(customer_id, Decimal("0")))
            if diff != 0:
                db.add(CustomerLedger(
                    customer_id=customer_id,
                    type="adjustment",
                    amount_usd=diff,
                    sale_id=sale.id,
                    note=note,
                    created_by=current_user.id,
                ))

        # ---- Keep a record of the edit ----
        old_lines = "\n".join(
            f"{i.qty} {u.name_en} × ${money(Decimal(i.unit_price_usd))}  {p.name_en} - {v.name}"
            for i, v, p, u in old_items
        )
        db.add(SaleEdit(
            sale_id=sale.id,
            shift_id=shift.id,
            edited_by=current_user.id,
            reason=(data.reason or "").strip() or None,
            old_total_usd=sale.total_usd,
            new_total_usd=total,
            old_debt_usd=sale.debt_usd,
            new_debt_usd=debt_usd,
            old_items=old_lines,
            change_currency=data.change_currency,
            change_amount=change_amount,
        ))

        # ---- Update the invoice itself ----
        for item, _, _, _ in old_items:
            db.delete(item)
        db.flush()
        for line in validated_items:
            db.add(SaleItem(sale_id=sale.id, **line))
        for p, payment_rate, amount_usd in new_payments:
            db.add(Payment(
                sale_id=sale.id,
                customer_id=None,
                shift_id=shift.id,
                currency=p.currency,
                amount=p.amount,
                exchange_rate=payment_rate,
                amount_usd=amount_usd,
                method=p.method,
                created_by=current_user.id,
            ))
        sale.customer_id = data.customer_id
        sale.sale_type = data.sale_type
        sale.subtotal_usd = subtotal
        sale.discount_usd = data.discount_usd
        sale.total_usd = total
        sale.paid_usd = paid_usd
        sale.debt_usd = debt_usd

        db.commit()
        db.refresh(sale)
    except HTTPException:
        db.rollback()
        raise

    result = SaleResponse.model_validate(sale).model_dump(mode="json")
    # For the receipt: change given back during this edit
    result["change_currency"] = data.change_currency
    result["change_amount"] = str(change_amount)
    return result


@router.post("/{sale_id}/void")
def void_sale(
    sale_id: int,
    data: SaleVoid,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("sales.void")),
):
    sale = db.query(Sale).filter(Sale.id == sale_id).with_for_update().first()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")

    _reverse_sale(db, sale, data.status, data.reason, current_user.id)
    db.commit()

    return {"id": sale.id, "invoice_no": sale.invoice_no, "status": sale.status}


# ------------------------------------------------------------------
# SALES HISTORY: paged list with names and totals
# ------------------------------------------------------------------
@router.get("/history")
def sales_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: str = Query("", max_length=100),
    status_filter: Literal["completed", "voided", "refunded"] | None = Query(None, alias="status"),
    cashier_id: int | None = Query(None, gt=0),
    customer_id: int | None = Query(None, gt=0),
    credit_only: bool = False,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("sales.view")),
):
    query = (
        db.query(Sale, Customer.name, func.coalesce(User.full_name, User.username))
        .outerjoin(Customer, Customer.id == Sale.customer_id)
        .outerjoin(User, User.id == Sale.cashier_id)
    )
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Sale.invoice_no.ilike(like), Customer.name.ilike(like), Customer.phone.ilike(like)))
    if status_filter:
        query = query.filter(Sale.status == status_filter)
    if cashier_id:
        query = query.filter(Sale.cashier_id == cashier_id)
    if customer_id:
        query = query.filter(Sale.customer_id == customer_id)
    if credit_only:
        query = query.filter(Sale.debt_usd > 0)
    if date_from:
        query = query.filter(Sale.created_at >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Sale.created_at < datetime.combine(date_to + timedelta(days=1), time.min))

    total = query.count()
    # Money totals count completed sales only
    sums = (
        query.filter(Sale.status == "completed")
        .with_entities(
            func.count(Sale.id),
            func.coalesce(func.sum(Sale.total_usd), 0),
            func.coalesce(func.sum(Sale.debt_usd), 0),
        )
        .one()
    )
    rows = (
        query.order_by(Sale.created_at.desc(), Sale.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    item_counts = dict(
        db.query(SaleItem.sale_id, func.count(SaleItem.id))
        .filter(SaleItem.sale_id.in_([s.id for s, _, _ in rows] or [0]))
        .group_by(SaleItem.sale_id)
        .all()
    )
    edit_counts = dict(
        db.query(SaleEdit.sale_id, func.count(SaleEdit.id))
        .filter(SaleEdit.sale_id.in_([s.id for s, _, _ in rows] or [0]))
        .group_by(SaleEdit.sale_id)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": {
            "completed": int(sums[0]),
            "total_usd": str(Decimal(sums[1]).quantize(CENT)),
            "credit_usd": str(Decimal(sums[2]).quantize(CENT)),
        },
        "items": [
            {
                "id": s.id,
                "invoice_no": s.invoice_no,
                "created_at": s.created_at,
                "sale_type": s.sale_type,
                "status": s.status,
                "customer_id": s.customer_id,
                "customer_name": customer_name,
                "cashier_name": cashier_name,
                "lines": item_counts.get(s.id, 0),
                "edits": edit_counts.get(s.id, 0),
                "total_usd": str(s.total_usd),
                "paid_usd": str(s.paid_usd),
                "debt_usd": str(s.debt_usd),
            }
            for s, customer_name, cashier_name in rows
        ],
    }


# Cashiers who have made sales (for the history filter)
@router.get("/cashiers")
def sale_cashiers(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rows = (
        db.query(User.id, func.coalesce(User.full_name, User.username))
        .join(Sale, Sale.cashier_id == User.id)
        .group_by(User.id)
        .order_by(func.coalesce(User.full_name, User.username))
        .all()
    )
    return [{"id": uid, "name": name} for uid, name in rows]


# ------------------------------------------------------------------
# ONE SALE: header, lines, payments, credit (also used to reprint)
# ------------------------------------------------------------------
@router.get("/{sale_id}/detail")
def sale_detail(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sale = db.get(Sale, sale_id)
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")

    lines = (
        db.query(SaleItem, ProductVariant, Product, Unit)
        .join(ProductVariant, ProductVariant.id == SaleItem.variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .join(Unit, Unit.id == SaleItem.unit_id)
        .filter(SaleItem.sale_id == sale.id)
        .order_by(SaleItem.id)
        .all()
    )
    payments = (
        db.query(Payment).filter(Payment.sale_id == sale.id).order_by(Payment.id).all()
    )
    ledger = (
        db.query(CustomerLedger).filter(CustomerLedger.sale_id == sale.id).order_by(CustomerLedger.id).all()
    )
    customer = db.get(Customer, sale.customer_id) if sale.customer_id else None
    cashier = db.get(User, sale.cashier_id)

    return {
        "sale": {
            "id": sale.id,
            "invoice_no": sale.invoice_no,
            "sale_type": sale.sale_type,
            "status": sale.status,
            "subtotal_usd": str(sale.subtotal_usd),
            "discount_usd": str(sale.discount_usd),
            "total_usd": str(sale.total_usd),
            "usd_buy_rate": str(sale.usd_buy_rate) if sale.usd_buy_rate is not None else None,
            "usd_sell_rate": str(sale.usd_sell_rate) if sale.usd_sell_rate is not None else None,
            "paid_usd": str(sale.paid_usd),
            "debt_usd": str(sale.debt_usd),
            "change_currency": sale.change_currency,
            "change_amount": str(sale.change_amount),
            "created_at": sale.created_at,
        },
        "cashier_name": (cashier.full_name or cashier.username) if cashier else "",
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "phone": customer.phone,
            "address": customer.address,
            "map_url": customer.map_url,
            "credit_limit_usd": str(customer.credit_limit_usd),
            "is_active": customer.is_active,
        } if customer else None,
        "items": [
            {
                "id": item.id,
                "product_id": product.id,
                "product_name_en": product.name_en,
                "product_name_km": product.name_km,
                "variant_id": variant.id,
                "variant_name": variant.name,
                "unit_id": unit.id,
                "unit_name_en": unit.name_en,
                "unit_name_km": unit.name_km,
                "qty": item.qty,
                "factor": item.factor,
                "unit_price_usd": str(item.unit_price_usd),
                "discount_usd": str(item.discount_usd),
                "line_total_usd": str(item.line_total_usd),
            }
            for item, variant, product, unit in lines
        ],
        "payments": [
            {
                "id": p.id,
                "method": p.method,
                "currency": p.currency,
                "amount": str(p.amount),
                "amount_usd": str(p.amount_usd),
            }
            for p in payments
        ],
        "ledger": [
            {"id": e.id, "type": e.type, "amount_usd": str(e.amount_usd), "note": e.note, "created_at": e.created_at}
            for e in ledger
        ],
        # Changes made after the sale, newest first
        "edits": [
            {
                "id": e.id,
                "edited_at": e.edited_at,
                "edited_by": name,
                "reason": e.reason,
                "old_total_usd": str(e.old_total_usd),
                "new_total_usd": str(e.new_total_usd),
                "old_debt_usd": str(e.old_debt_usd),
                "new_debt_usd": str(e.new_debt_usd),
                "old_items": e.old_items,
                "change_currency": e.change_currency,
                "change_amount": str(e.change_amount),
            }
            for e, name in db.query(SaleEdit, func.coalesce(User.full_name, User.username))
            .join(User, User.id == SaleEdit.edited_by)
            .filter(SaleEdit.sale_id == sale.id)
            .order_by(SaleEdit.edited_at.desc(), SaleEdit.id.desc())
            .all()
        ],
    }


# GET SALE BY ID
@router.get(
    "/{sale_id}",
    response_model=SaleResponse,
)
def get_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):

    sale = db.query(Sale).filter(
        Sale.id == sale_id
    ).first()

    if not sale:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sale not found",
        )

    return sale


# UPDATE SALE STATUS
@router.patch(
    "/{sale_id}/status",
    response_model=SaleResponse,
)
def update_sale_status(
    sale_id: int,
    status_data: SaleStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("sales.void")),
):

    sale = db.query(Sale).filter(
        Sale.id == sale_id
    ).with_for_update().first()

    if not sale:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sale not found",
        )

    # Same as POST /sales/{id}/void: stock goes back and the credit is cancelled
    _reverse_sale(db, sale, status_data.status, "status changed", current_user.id)

    db.commit()
    db.refresh(sale)

    return sale
