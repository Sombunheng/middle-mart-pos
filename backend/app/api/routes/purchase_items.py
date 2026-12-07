
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db

from app.models.purchase_item import PurchaseItem
from app.models.purchase import Purchase
from app.models.product import Product
from app.models.unit import Unit
from app.models.product_unit import ProductUnit

from app.schemas.purchase_item import (
    PurchaseItemCreate,
    PurchaseItemUpdate,
    PurchaseItemResponse,
)

from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/purchase-items",
    tags=["Purchase Items"],
)


# HELPER: GET PRODUCT UNIT AND FACTOR
def get_product_unit(
    db: Session,
    product_id: int,
    unit_id: int,
):
    product_unit = db.query(ProductUnit).filter(
        ProductUnit.product_id == product_id,
        ProductUnit.unit_id == unit_id,
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This unit is not configured for this product",
        )

    return product_unit


# CREATE PURCHASE ITEM
@router.post(
    "/",
    response_model=PurchaseItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_purchase_item(
    item_data: PurchaseItemCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    # Check purchase exists
    purchase = db.query(Purchase).filter(
        Purchase.id == item_data.purchase_id,
    ).first()

    if not purchase:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase not found",
        )

    # Check product exists
    product = db.query(Product).filter(
        Product.id == item_data.product_id,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    # Check unit exists
    unit = db.query(Unit).filter(
        Unit.id == item_data.unit_id,
    ).first()

    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unit not found",
        )

    # Get conversion factor from ProductUnit
    product_unit = get_product_unit(
        db,
        item_data.product_id,
        item_data.unit_id,
    )

    new_item = PurchaseItem(
        purchase_id=item_data.purchase_id,
        product_id=item_data.product_id,
        unit_id=item_data.unit_id,
        qty=item_data.qty,
        factor=product_unit.factor,
        cost_usd=item_data.cost_usd,
    )

    db.add(new_item)

    try:
        db.commit()
        db.refresh(new_item)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create purchase item",
        )

    return new_item


# GET ALL PURCHASE ITEMS
@router.get(
    "/",
    response_model=list[PurchaseItemResponse],
)
def get_purchase_items(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    items = (
        db.query(PurchaseItem)
        .order_by(PurchaseItem.id.desc())
        .all()
    )

    return items


# GET PURCHASE ITEMS BY PURCHASE ID
@router.get(
    "/purchase/{purchase_id}",
    response_model=list[PurchaseItemResponse],
)
def get_items_by_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    purchase = db.query(Purchase).filter(
        Purchase.id == purchase_id,
    ).first()

    if not purchase:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase not found",
        )

    items = (
        db.query(PurchaseItem)
        .filter(PurchaseItem.purchase_id == purchase_id)
        .order_by(PurchaseItem.id)
        .all()
    )

    return items


# GET PURCHASE ITEM BY ID
@router.get(
    "/{item_id}",
    response_model=PurchaseItemResponse,
)
def get_purchase_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    item = db.query(PurchaseItem).filter(
        PurchaseItem.id == item_id,
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase item not found",
        )

    return item


# UPDATE PURCHASE ITEM
@router.put(
    "/{item_id}",
    response_model=PurchaseItemResponse,
)
def update_purchase_item(
    item_id: int,
    item_data: PurchaseItemUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    item = db.query(PurchaseItem).filter(
        PurchaseItem.id == item_id,
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase item not found",
        )

    update_data = item_data.model_dump(exclude_unset=True)

    new_product_id = update_data.get(
        "product_id",
        item.product_id,
    )

    new_unit_id = update_data.get(
        "unit_id",
        item.unit_id,
    )

    # Validate product if changed
    if "product_id" in update_data:
        product = db.query(Product).filter(
            Product.id == new_product_id,
            Product.is_active == True,
        ).first()

        if not product:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Product not found",
            )

    # Validate unit if changed
    if "unit_id" in update_data:
        unit = db.query(Unit).filter(
            Unit.id == new_unit_id,
        ).first()

        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Unit not found",
            )

    # Refresh factor if product or unit changes
    if (
        "product_id" in update_data
        or "unit_id" in update_data
    ):
        product_unit = get_product_unit(
            db,
            new_product_id,
            new_unit_id,
        )

        item.factor = product_unit.factor

    for field, value in update_data.items():
        setattr(item, field, value)

    try:
        db.commit()
        db.refresh(item)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not update purchase item",
        )

    return item


# DELETE PURCHASE ITEM
@router.delete(
    "/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_purchase_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("purchases.manage")),
):
    item = db.query(PurchaseItem).filter(
        PurchaseItem.id == item_id,
    ).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase item not found",
        )

    db.delete(item)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not delete purchase item",
        )

    return None
