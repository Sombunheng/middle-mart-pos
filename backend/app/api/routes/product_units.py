
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.models.product_unit import ProductUnit
from app.models.product import Product
from app.models.unit import Unit

from app.schemas.product_unit import (
    ProductUnitCreate,
    ProductUnitUpdate,
    ProductUnitResponse,
)

from app.api.deps import get_current_user, require_permission
from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.schemas.product_unit import ProductUnitPrice, ProductUnitPriceIn
from app.services.pricing_service import main_price_group


router = APIRouter(
    prefix="/product-units",
    tags=["Product Units"],
)


# CREATE PRODUCT UNIT
@router.post(
    "/",
    response_model=ProductUnitResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_product_unit(
    unit_data: ProductUnitCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    # Check product exists
    product = db.query(Product).filter(
        Product.id == unit_data.product_id,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    # Check unit exists
    unit = db.query(Unit).filter(
        Unit.id == unit_data.unit_id,
    ).first()

    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unit not found",
        )

    # Check duplicate unit for this product
    existing_unit = db.query(ProductUnit).filter(
        ProductUnit.product_id == unit_data.product_id,
        ProductUnit.unit_id == unit_data.unit_id,
    ).first()

    if existing_unit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This unit already exists for this product",
        )

    # Check duplicate level for this product
    existing_level = db.query(ProductUnit).filter(
        ProductUnit.product_id == unit_data.product_id,
        ProductUnit.level == unit_data.level,
    ).first()

    if existing_level:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This level already exists for this product",
        )

    

    new_product_unit = ProductUnit(
    product_id=unit_data.product_id,
    unit_id=unit_data.unit_id,
    level=unit_data.level,
    factor=unit_data.factor,
    )

    db.add(new_product_unit)

    try:
        db.commit()
        db.refresh(new_product_unit)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product unit violates a database constraint",
        )

    return new_product_unit


# GET ALL PRODUCT UNITS
@router.get(
    "/",
    response_model=list[ProductUnitResponse],
)
def get_product_units(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    product_units = (
        db.query(ProductUnit)
        .order_by(
            ProductUnit.product_id,
            ProductUnit.level,
        )
        .all()
    )

    return product_units


# GET PRODUCT UNITS BY PRODUCT ID
@router.get(
    "/product/{product_id}",
    response_model=list[ProductUnitResponse],
)
def get_units_by_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    product = db.query(Product).filter(
        Product.id == product_id,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    product_units = (
        db.query(ProductUnit)
        .filter(ProductUnit.product_id == product_id)
        .order_by(ProductUnit.level)
        .all()
    )

    return product_units


# PRICES OF ALL PRODUCT UNITS (from each product's main price group)
@router.get(
    "/prices",
    response_model=list[ProductUnitPrice],
)
def get_product_unit_prices(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    products = (
        db.query(Product)
        .options(
            selectinload(Product.price_groups).selectinload(PriceGroup.prices),
            selectinload(Product.variants),
        )
        .filter(Product.price_groups.any())
        .all()
    )

    result = []
    for product in products:
        group = main_price_group(db, product)
        for price in group.prices:
            result.append({
                "product_unit_id": price.product_unit_id,
                "price_usd": price.price_usd,
            })

    return result


# SET OR CLEAR THE SELLING PRICE OF ONE PRODUCT UNIT
@router.put(
    "/{product_unit_id}/price",
    response_model=ProductUnitPrice,
)
def set_product_unit_price(
    product_unit_id: int,
    data: ProductUnitPriceIn,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    product_unit = db.get(ProductUnit, product_unit_id)

    if not product_unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product unit not found",
        )

    group = main_price_group(db, product_unit.product)

    price = db.query(PriceGroupPrice).filter(
        PriceGroupPrice.price_group_id == group.id,
        PriceGroupPrice.product_unit_id == product_unit_id,
    ).first()

    if data.price_usd is None:
        # Clear the price
        if price:
            db.delete(price)
    elif price:
        price.price_usd = data.price_usd
    else:
        db.add(PriceGroupPrice(
            price_group_id=group.id,
            product_unit_id=product_unit_id,
            price_usd=data.price_usd,
        ))

    db.commit()

    return {"product_unit_id": product_unit_id, "price_usd": data.price_usd}


# GET PRODUCT UNIT BY ID
@router.get(
    "/{product_unit_id}",
    response_model=ProductUnitResponse,
)
def get_product_unit(
    product_unit_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    product_unit = db.query(ProductUnit).filter(
        ProductUnit.id == product_unit_id,
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product unit not found",
        )

    return product_unit


# UPDATE PRODUCT UNIT
@router.put(
    "/{product_unit_id}",
    response_model=ProductUnitResponse,
)
def update_product_unit(
    product_unit_id: int,
    unit_data: ProductUnitUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    product_unit = db.query(ProductUnit).filter(
        ProductUnit.id == product_unit_id,
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product unit not found",
        )

    update_data = unit_data.model_dump(exclude_unset=True)

    # Check duplicate level
    new_level = update_data.get("level")

    if new_level is not None:
        existing_level = db.query(ProductUnit).filter(
            ProductUnit.product_id == product_unit.product_id,
            ProductUnit.level == new_level,
            ProductUnit.id != product_unit_id,
        ).first()

        if existing_level:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This level already exists for this product",
            )

    
    for field, value in update_data.items():
        setattr(product_unit, field, value)

    try:
        db.commit()
        db.refresh(product_unit)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product unit violates a database constraint",
        )

    return product_unit


# DELETE PRODUCT UNIT
@router.delete(
    "/{product_unit_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_product_unit(
    product_unit_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    product_unit = db.query(ProductUnit).filter(
        ProductUnit.id == product_unit_id,
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product unit not found",
        )

    db.delete(product_unit)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete this product unit because it is being used",
        )

    return None
