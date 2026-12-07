
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission

from app.models.product import Product
from app.models.price_group import PriceGroup

from app.schemas.price_group import (
    PriceGroupCreate,
    PriceGroupUpdate,
    PriceGroupResponse,
)


router = APIRouter(
    prefix="/price-groups",
    tags=["Price Groups"],
)


# GET all price groups
@router.get(
    "/",
    response_model=list[PriceGroupResponse],
)
def get_price_groups(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(PriceGroup)
        .options(selectinload(PriceGroup.prices))
        .order_by(PriceGroup.id)
        .all()
    )


# GET one price group
@router.get(
    "/{group_id}",
    response_model=PriceGroupResponse,
)
def get_price_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    group = (
        db.query(PriceGroup)
        .options(selectinload(PriceGroup.prices))
        .filter(PriceGroup.id == group_id)
        .first()
    )

    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Price group not found",
        )

    return group


# CREATE a price group
@router.post(
    "/",
    response_model=PriceGroupResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_price_group(
    group_data: PriceGroupCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    product = db.query(Product).filter(
        Product.id == group_data.product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    new_group = PriceGroup(
        product_id=group_data.product_id,
        name=group_data.name.strip(),
    )

    db.add(new_group)

    try:
        db.commit()
        db.refresh(new_group)
        return new_group

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A price group with this name already exists for this product",
        )


# UPDATE a price group
@router.put(
    "/{group_id}",
    response_model=PriceGroupResponse,
)
def update_price_group(
    group_id: int,
    group_data: PriceGroupUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    group = (
        db.query(PriceGroup)
        .options(selectinload(PriceGroup.prices))
        .filter(PriceGroup.id == group_id)
        .first()
    )

    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Price group not found",
        )

    if group_data.name is not None:
        group.name = group_data.name.strip()

    try:
        db.commit()
        db.refresh(group)
        return group

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A price group with this name already exists for this product",
        )


# DELETE a price group
@router.delete(
    "/{group_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_price_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.delete")),
):
    group = db.query(PriceGroup).filter(
        PriceGroup.id == group_id
    ).first()

    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Price group not found",
        )

    # Prevent deleting a group that is assigned to variants
    if group.variants:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete this price group because product variants are using it",
        )

    db.delete(group)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete this price group because it is being used",
        )
