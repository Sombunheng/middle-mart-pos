
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.models.product import Product
from app.models.product_variant import ProductVariant
from app.schemas.product_variant import (
    ProductVariantCreate,
    ProductVariantUpdate,
    ProductVariantResponse,
)
from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/products/{product_id}/variants",
    tags=["Product Variants"],
)


def get_parent_product(product_id: int, db: Session):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    return product


@router.post(
    "/",
    response_model=ProductVariantResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permission("products.manage"))],
)
def create_variant(
    product_id: int,
    variant_data: ProductVariantCreate,
    db: Session = Depends(get_db),
):
    product = get_parent_product(product_id, db)

    if not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add variants to an inactive product",
        )

    # Check duplicate SKU
    existing_sku = db.query(ProductVariant).filter(
        ProductVariant.sku == variant_data.sku
    ).first()

    if existing_sku:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Variant SKU already exists",
        )

    # Check duplicate barcode when provided
    if variant_data.barcode:
        existing_barcode = db.query(ProductVariant).filter(
            ProductVariant.barcode == variant_data.barcode
        ).first()

        if existing_barcode:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Variant barcode already exists",
            )

    existing_name = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id,
        ProductVariant.name == variant_data.name,
    ).first()

    if existing_name:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This variant name already exists for this product",
        )

    new_variant = ProductVariant(
        product_id=product_id,
        **variant_data.model_dump(),
    )

    try:
        db.add(new_variant)
        db.commit()
        db.refresh(new_variant)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Variant SKU, barcode, or name already exists",
        )

    return new_variant


@router.get(
    "/",
    response_model=list[ProductVariantResponse],
    dependencies=[Depends(get_current_user)],
)
def get_variants(
    product_id: int,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    get_parent_product(product_id, db)

    return (
        db.query(ProductVariant)
        .filter(
            ProductVariant.product_id == product_id,
            ProductVariant.is_active == True,
        )
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get(
    "/{variant_id}",
    response_model=ProductVariantResponse,
    dependencies=[Depends(get_current_user)],
)
def get_variant(
    product_id: int,
    variant_id: int,
    db: Session = Depends(get_db),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id,
        ProductVariant.product_id == product_id,
        ProductVariant.is_active == True,
    ).first()

    if not variant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Variant not found",
        )

    return variant


@router.put(
    "/{variant_id}",
    response_model=ProductVariantResponse,
    dependencies=[Depends(require_permission("products.manage"))],
)
def update_variant(
    product_id: int,
    variant_id: int,
    variant_data: ProductVariantUpdate,
    db: Session = Depends(get_db),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id,
        ProductVariant.product_id == product_id,
        ProductVariant.is_active == True,
    ).first()

    if not variant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Variant not found",
        )

    update_data = variant_data.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        if value is None and field != "barcode" and field != "image_url":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{field} cannot be null",
            )

    if "sku" in update_data:
        existing = db.query(ProductVariant).filter(
            ProductVariant.sku == update_data["sku"],
            ProductVariant.id != variant_id,
        ).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another variant already uses this SKU",
            )

    if "barcode" in update_data and update_data["barcode"] is not None:
        existing = db.query(ProductVariant).filter(
            ProductVariant.barcode == update_data["barcode"],
            ProductVariant.id != variant_id,
        ).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another variant already uses this barcode",
            )

    if "name" in update_data:
        existing = db.query(ProductVariant).filter(
            ProductVariant.product_id == product_id,
            ProductVariant.name == update_data["name"],
            ProductVariant.id != variant_id,
        ).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This variant name already exists for this product",
            )

    for field, value in update_data.items():
        setattr(variant, field, value)

    try:
        db.commit()
        db.refresh(variant)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Variant SKU, barcode, or name already exists",
        )

    return variant


@router.patch(
    "/{variant_id}/status",
    response_model=ProductVariantResponse,
    dependencies=[Depends(require_permission("products.manage"))],
)
def update_variant_status(
    product_id: int,
    variant_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id,
        ProductVariant.product_id == product_id,
    ).first()

    if not variant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Variant not found",
        )

    variant.is_active = is_active

    db.commit()
    db.refresh(variant)

    return variant
