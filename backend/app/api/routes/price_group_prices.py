
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission

from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.models.product_unit import ProductUnit

from app.schemas.price_group import (
    PriceGroupPriceCreate,
    PriceGroupPriceUpdate,
    PriceGroupPriceResponse,
)


router = APIRouter(
    prefix="/price-groups",
    tags=["Price Group Prices"],
)


# GET all prices in a price group
@router.get(
    "/{group_id}/prices",
    response_model=list[PriceGroupPriceResponse],
)
def get_group_prices(
    group_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    group = db.query(PriceGroup).filter(
        PriceGroup.id == group_id
    ).first()

    if not group:
        raise HTTPException(
            status_code=404,
            detail="Price group not found",
        )

    return db.query(PriceGroupPrice).filter(
        PriceGroupPrice.price_group_id == group_id
    ).all()


# CREATE or UPDATE a price
@router.post(
    "/{group_id}/prices",
    response_model=PriceGroupPriceResponse,
)
def create_or_update_price(
    group_id: int,
    price_data: PriceGroupPriceCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    group = db.query(PriceGroup).filter(
        PriceGroup.id == group_id
    ).first()

    if not group:
        raise HTTPException(
            status_code=404,
            detail="Price group not found",
        )

    product_unit = db.query(ProductUnit).filter(
        ProductUnit.id == price_data.product_unit_id
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=404,
            detail="Product unit not found",
        )

    # Ensure the product unit belongs to this group’s product
    if product_unit.product_id != group.product_id:
        raise HTTPException(
            status_code=400,
            detail="Product unit does not belong to this price group",
        )

    existing_price = db.query(PriceGroupPrice).filter(
        PriceGroupPrice.price_group_id == group_id,
        PriceGroupPrice.product_unit_id == price_data.product_unit_id,
    ).first()

    if existing_price:
        existing_price.price_usd = price_data.price_usd
        db.commit()
        db.refresh(existing_price)
        return existing_price

    new_price = PriceGroupPrice(
        price_group_id=group_id,
        product_unit_id=price_data.product_unit_id,
        price_usd=price_data.price_usd,
    )

    db.add(new_price)

    try:
        db.commit()
        db.refresh(new_price)
        return new_price

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not save price",
        )


# UPDATE an existing price
@router.put(
    "/{group_id}/prices/{price_id}",
    response_model=PriceGroupPriceResponse,
)
def update_price(
    group_id: int,
    price_id: int,
    price_data: PriceGroupPriceUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    price = db.query(PriceGroupPrice).filter(
        PriceGroupPrice.id == price_id,
        PriceGroupPrice.price_group_id == group_id,
    ).first()

    if not price:
        raise HTTPException(
            status_code=404,
            detail="Price not found",
        )

    price.price_usd = price_data.price_usd

    db.commit()
    db.refresh(price)

    return price


# DELETE a price
@router.delete(
    "/{group_id}/prices/{price_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_price(
    group_id: int,
    price_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.delete")),
):
    price = db.query(PriceGroupPrice).filter(
        PriceGroupPrice.id == price_id,
        PriceGroupPrice.price_group_id == group_id,
    ).first()

    if not price:
        raise HTTPException(
            status_code=404,
            detail="Price not found",
        )

    db.delete(price)
    db.commit()
