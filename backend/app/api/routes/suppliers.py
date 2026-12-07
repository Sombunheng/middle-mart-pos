from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission

from app.models.supplier import Supplier
from app.models.purchase import Purchase

from app.schemas.supplier import (
    SupplierCreate,
    SupplierUpdate,
    SupplierResponse,
)


router = APIRouter(
    prefix="/suppliers",
    tags=["Suppliers"],
)


# CREATE SUPPLIER
@router.post(
    "/",
    response_model=SupplierResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_supplier(
    supplier_data: SupplierCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    name = supplier_data.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Supplier name cannot be empty",
        )

    supplier = Supplier(
        name=name,
        phone=supplier_data.phone,
        address=supplier_data.address,
    )

    db.add(supplier)

    try:
        db.commit()
        db.refresh(supplier)
        return supplier

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not create supplier",
        )


# GET ALL SUPPLIERS
@router.get(
    "/",
    response_model=list[SupplierResponse],
)
def get_suppliers(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return db.query(Supplier).order_by(
        Supplier.id.desc()
    ).all()


# SUPPLIERS WITH PURCHASE STATS (Suppliers page)
@router.get("/with-stats")
def get_suppliers_with_stats(
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.view")),
):
    rows = (
        db.query(
            Supplier,
            func.count(Purchase.id),
            func.coalesce(func.sum(Purchase.total_usd), 0),
            func.max(Purchase.created_at),
        )
        .outerjoin(Purchase, Purchase.supplier_id == Supplier.id)
        .group_by(Supplier.id)
        .order_by(Supplier.name)
        .all()
    )
    return [
        {
            "id": s.id,
            "name": s.name,
            "phone": s.phone,
            "address": s.address,
            "purchase_count": int(count),
            "total_usd": str(total),
            "last_purchase_at": last_at,
        }
        for s, count, total, last_at in rows
    ]


# GET SUPPLIER BY ID
@router.get(
    "/{supplier_id}",
    response_model=SupplierResponse,
)
def get_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=404,
            detail="Supplier not found",
        )

    return supplier


# UPDATE SUPPLIER
@router.put(
    "/{supplier_id}",
    response_model=SupplierResponse,
)
def update_supplier(
    supplier_id: int,
    supplier_data: SupplierUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=404,
            detail="Supplier not found",
        )

    update_data = supplier_data.model_dump(
        exclude_unset=True
    )

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No fields provided for update",
        )

    if "name" in update_data:
        if update_data["name"] is None:
            raise HTTPException(
                status_code=400,
                detail="Supplier name cannot be null",
            )

        update_data["name"] = update_data["name"].strip()

        if not update_data["name"]:
            raise HTTPException(
                status_code=400,
                detail="Supplier name cannot be empty",
            )

    for field, value in update_data.items():
        setattr(supplier, field, value)

    try:
        db.commit()
        db.refresh(supplier)
        return supplier

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not update supplier",
        )


# DELETE SUPPLIER
@router.delete(
    "/{supplier_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id
    ).first()

    if not supplier:
        raise HTTPException(
            status_code=404,
            detail="Supplier not found",
        )

    # Prevent deleting suppliers with purchase history
    has_purchases = db.query(Purchase.id).filter(
        Purchase.supplier_id == supplier_id
    ).first()

    if has_purchases:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete supplier with existing purchases",
        )

    db.delete(supplier)
    db.commit()

    return None