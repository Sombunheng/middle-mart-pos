
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.customer import Customer
from app.models.customer_ledger import CustomerLedger
from app.models.payment import Payment
from app.models.sale import Sale

from app.schemas.customer import (
    CustomerCreate,
    CustomerPage,
    CustomerUpdate,
    CustomerResponse,
)

from app.api.deps import get_current_user, require_permission
from datetime import datetime, timezone
from app.core.security import hash_password
from app.schemas.shop import OnlinePasswordSet, normalize_phone
from app.services.online_order_service import find_customer_by_phone


router = APIRouter(
    prefix="/customers",
    tags=["Customers"],
)


# CREATE CUSTOMER
@router.post(
    "/",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_customer(
    customer_data: CustomerCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.manage")),
):
    # Check duplicate phone number (if provided)
    if customer_data.phone:
        existing_customer = db.query(Customer).filter(
            Customer.phone == customer_data.phone,
        ).first()

        if existing_customer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number already exists",
            )

    new_customer = Customer(
        name=customer_data.name,
        phone=customer_data.phone,
        address=customer_data.address,
        map_url=customer_data.map_url,
        credit_limit_usd=customer_data.credit_limit_usd,
    )

    db.add(new_customer)

    try:
        db.commit()
        db.refresh(new_customer)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create customer",
        )

    return new_customer


# GET ALL CUSTOMERS
@router.get(
    "/",
    response_model=list[CustomerResponse],
)
def get_customers(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    customers = db.query(Customer).order_by(Customer.id.desc()).all()

    return customers


# PAGED CUSTOMER LIST (management screen)
# Declared before /{customer_id} so "search" is not read as an id.
@router.get(
    "/search",
    response_model=CustomerPage,
)
def search_customers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: str = Query("", max_length=100),
    status_filter: Literal["all", "active", "inactive"] = Query("all", alias="status"),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    # Counts for the summary cards cover every customer
    all_counts = dict(
        db.query(Customer.is_active, func.count(Customer.id))
        .group_by(Customer.is_active)
        .all()
    )
    total_with_map = (
        db.query(func.count(Customer.id))
        .filter(Customer.map_url.is_not(None))
        .scalar()
    )

    query = db.query(Customer)

    keyword = q.strip()
    if keyword:
        like = f"%{keyword}%"
        query = query.filter(or_(
            Customer.name.ilike(like),
            Customer.phone.ilike(like),
            Customer.address.ilike(like),
        ))

    if status_filter == "active":
        query = query.filter(Customer.is_active.is_(True))
    elif status_filter == "inactive":
        query = query.filter(Customer.is_active.is_(False))

    total = query.count()

    items = (
        query.order_by(Customer.name, Customer.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_all": all_counts.get(True, 0) + all_counts.get(False, 0),
        "total_active": all_counts.get(True, 0),
        "total_inactive": all_counts.get(False, 0),
        "total_with_map": total_with_map,
    }


# GET CUSTOMER BY ID
@router.get(
    "/{customer_id}",
    response_model=CustomerResponse,
)
def get_customer(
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

    return customer


# UPDATE CUSTOMER
@router.put(
    "/{customer_id}",
    response_model=CustomerResponse,
)
def update_customer(
    customer_id: int,
    customer_data: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.manage")),
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    update_data = customer_data.model_dump(exclude_unset=True)

    # Check duplicate phone number
    new_phone = update_data.get("phone")

    if new_phone:
        existing_customer = db.query(Customer).filter(
            Customer.phone == new_phone,
            Customer.id != customer_id,
        ).first()

        if existing_customer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number already exists",
            )

    for field, value in update_data.items():
        setattr(customer, field, value)

    try:
        db.commit()
        db.refresh(customer)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not update customer",
        )

    return customer


# DEACTIVATE CUSTOMER
@router.patch(
    "/{customer_id}/deactivate",
    response_model=CustomerResponse,
)
def deactivate_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.manage")),
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    customer.is_active = False

    db.commit()
    db.refresh(customer)

    return customer


# ACTIVATE CUSTOMER
@router.patch(
    "/{customer_id}/activate",
    response_model=CustomerResponse,
)
def activate_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.manage")),
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    customer.is_active = True

    db.commit()
    db.refresh(customer)

    return customer


# DELETE CUSTOMER
# Only customers with no sales, payments or debt records can be deleted.
# Customers with history must be deactivated instead, so old invoices stay correct.
@router.delete(
    "/{customer_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.delete")),
):

    customer = db.query(Customer).filter(
        Customer.id == customer_id,
    ).first()

    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )

    has_history = (
        db.query(Sale.id).filter(Sale.customer_id == customer_id).first()
        or db.query(Payment.id).filter(Payment.customer_id == customer_id).first()
        or db.query(CustomerLedger.id).filter(CustomerLedger.customer_id == customer_id).first()
    )
    if has_history:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This customer has sales or debt history and cannot be deleted. "
                "Deactivate the customer instead."
            ),
        )

    db.delete(customer)
    db.commit()

    return None


# ---------------------------------------------------------------------------
# Online shop access. Customers can't sign themselves up; an admin or manager
# sets a password here, after the customer asks (e.g. on Telegram). The
# customer then signs in on the online shop with their phone + this password.
# ---------------------------------------------------------------------------

@router.put(
    "/{customer_id}/online-password",
    response_model=CustomerResponse,
)
def set_online_password(
    customer_id: int,
    data: OnlinePasswordSet,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.online_access")),
):
    """Create the customer's online account, or reset its password.
    Resetting signs the customer out everywhere."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    if not customer.is_active:
        raise HTTPException(status_code=400, detail="Activate this customer first.")
    if not customer.phone:
        raise HTTPException(status_code=400, detail="Add a phone number first. Customers sign in with their phone.")
    try:
        phone = normalize_phone(customer.phone)
    except ValueError:
        raise HTTPException(status_code=400, detail="This customer's phone number isn't valid. Fix it first.")

    # Sign-in is by phone, so two accounts can't share one number
    other = find_customer_by_phone(db, phone, exclude_id=customer.id)
    if other is not None and other.password_hash:
        raise HTTPException(
            status_code=400,
            detail=f"{other.name} already has an online account with this phone number.",
        )

    customer.password_hash = hash_password(data.password)
    customer.registered_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(customer)
    return customer


@router.delete(
    "/{customer_id}/online-password",
    response_model=CustomerResponse,
)
def remove_online_access(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("customers.online_access")),
):
    """Turn off online shop sign-in for this customer (signs them out now).
    Their orders and history stay."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    customer.password_hash = None
    customer.registered_at = None
    db.commit()
    db.refresh(customer)
    return customer
