
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission

from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.product import Product
from app.models.product_variant import ProductVariant
from app.models.unit import Unit
from app.models.product_unit import ProductUnit

from app.schemas.sale_item import (
    SaleItemCreate,
    SaleItemResponse,
)


router = APIRouter(
    prefix="/sale-items",
    tags=["Sale Items"],
)


# CREATE SALE ITEM

@router.post(
    "/",
    response_model=SaleItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_sale_item(
    item_data: SaleItemCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("pos.use")),
):
    # 1. Check sale
    sale = db.query(Sale).filter(
        Sale.id == item_data.sale_id
    ).first()

    if not sale:
        raise HTTPException(
            status_code=404,
            detail="Sale not found",
        )

    # 2. Check product variant
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == item_data.variant_id,
        ProductVariant.is_active.is_(True),
    ).first()

    if not variant:
        raise HTTPException(
            status_code=404,
            detail="Product variant not found or inactive",
        )

    # 3. Check parent product
    product = db.query(Product).filter(
        Product.id == variant.product_id,
        Product.is_active.is_(True),
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Parent product not found or inactive",
        )

    # 4. Check unit
    unit = db.query(Unit).filter(
        Unit.id == item_data.unit_id
    ).first()

    if not unit:
        raise HTTPException(
            status_code=404,
            detail="Unit not found",
        )

    # 5. Find the configured product unit
    product_unit = db.query(ProductUnit).filter(
        ProductUnit.product_id == product.id,
        ProductUnit.unit_id == item_data.unit_id,
    ).first()

    if not product_unit:
        raise HTTPException(
            status_code=400,
            detail="This unit is not configured for this product",
        )

    # 6. Get selling price from the database
    unit_price = product_unit.price_usd

    if unit_price is None or unit_price <= 0:
        raise HTTPException(
            status_code=400,
            detail="Selling price is not configured for this product unit",
        )

    # 7. Calculate subtotal
    subtotal = Decimal(item_data.qty) * unit_price

    # 8. Validate discount
    discount = item_data.discount_usd

    if discount > subtotal:
        raise HTTPException(
            status_code=400,
            detail="Discount cannot exceed item subtotal",
        )

    # 9. Calculate final line total
    line_total = (subtotal - discount).quantize(
        Decimal("0.01")
    )

    # 10. Create sale item
    sale_item = SaleItem(
        sale_id=item_data.sale_id,
        variant_id=variant.id,
        unit_id=item_data.unit_id,
        qty=item_data.qty,
        factor=product_unit.factor,
        unit_price_usd=unit_price,
        discount_usd=discount,
        line_total_usd=line_total,
    )

    try:
        db.add(sale_item)
        db.commit()
        db.refresh(sale_item)

        return sale_item

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not create sale item",
        )


# GET ALL SALE ITEMS
@router.get(
    "/",
    response_model=list[SaleItemResponse],
)
def get_sale_items(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(SaleItem)
        .order_by(SaleItem.id.desc())
        .all()
    )


# GET ITEMS BY SALE ID
@router.get(
    "/sale/{sale_id}",
    response_model=list[SaleItemResponse],
)
def get_items_by_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    sale = db.query(Sale).filter(
        Sale.id == sale_id
    ).first()

    if not sale:
        raise HTTPException(
            status_code=404,
            detail="Sale not found",
        )

    return db.query(SaleItem).filter(
        SaleItem.sale_id == sale_id
    ).all()


# GET SALE ITEM BY ID
@router.get(
    "/{item_id}",
    response_model=SaleItemResponse,
)
def get_sale_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    item = db.query(SaleItem).filter(
        SaleItem.id == item_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Sale item not found",
        )

    return item
