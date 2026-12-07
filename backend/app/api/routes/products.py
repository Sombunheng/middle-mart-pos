from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError


from app.core.database import get_db
from app.models.product import Product 
from app.schemas.product import ProductCreate, ProductPage, ProductResponse , ProductUpdate
from app.api.deps import get_current_user, require_permission
from app.core.config import UPLOAD_DIR
from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.stock_movement import StockMovement
from app.models.unit import Unit
from app.schemas.product_selling import SellingSetupIn, SellingSetupOut
from app.schemas.product_detail import ProductDetail
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.user import User
from app.services.pricing_service import main_price_group as _main_price_group

PRODUCT_IMAGE_DIR = UPLOAD_DIR / "products"
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}

router = APIRouter(
    prefix="/products",
    tags=["Products"],
)

@router.post(
    "/",
    dependencies=[
        Depends(require_permission("products.manage"))
    ],
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_product(
    product_data: ProductCreate,
    db: Session = Depends(get_db),
):
    # Check if SKU already exists
    existing_product = db.query(Product).filter(
        Product.sku == product_data.sku
    ).first()

    if existing_product:
        raise HTTPException(
            status_code=400,
            detail="Product SKU already exists",
        )

    # Create new product
    new_product = Product(**product_data.model_dump())

    try:
        db.add(new_product)
        db.commit()
        db.refresh(new_product)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category_id or base_unit_id",
        )

    return new_product

@router.get("/",response_model=list[ProductResponse] , 
)
def get_products( 
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    products = (
        db.query(Product)
        .filter(Product.is_active == True)
        .offset(skip)
        .limit(limit)
        .all()
    )

    return products

# PAGED PRODUCT LIST (management screen)
# Declared before /{product_id} so "search" is not read as an id.
@router.get(
    "/search",
    response_model=ProductPage,
    dependencies=[Depends(get_current_user)],
)
def search_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: str = Query("", max_length=100),
    status_filter: Literal["all", "active", "inactive"] = Query("all", alias="status"),
    category_id: int | None = Query(None, gt=0),
    db: Session = Depends(get_db),
):
    # Counts for the summary cards cover every product.
    all_counts = dict(
        db.query(Product.is_active, func.count(Product.id))
        .group_by(Product.is_active)
        .all()
    )

    query = db.query(Product)

    keyword = q.strip()
    if keyword:
        like = f"%{keyword}%"
        query = query.filter(or_(
            Product.name_en.ilike(like),
            Product.name_km.ilike(like),
            Product.sku.ilike(like),
        ))

    if category_id is not None:
        query = query.filter(Product.category_id == category_id)

    # Matches per status for the current search (before the status filter).
    counts = dict(
        query.with_entities(Product.is_active, func.count(Product.id))
        .group_by(Product.is_active)
        .all()
    )
    total_active = counts.get(True, 0)
    total_inactive = counts.get(False, 0)

    if status_filter == "active":
        query = query.filter(Product.is_active.is_(True))
        total = total_active
    elif status_filter == "inactive":
        query = query.filter(Product.is_active.is_(False))
        total = total_inactive
    else:
        total = total_active + total_inactive

    items = (
        query.options(selectinload(Product.variants))
        .order_by(Product.name_en, Product.id)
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
    }


@router.get("/{product_id}", response_model=ProductResponse , dependencies=[Depends(get_current_user)],
)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(
        Product.id == product_id,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    return product

@router.put("/{product_id}" ,
            dependencies=[
                Depends(require_permission("products.manage"))
            ], 
            response_model= ProductResponse)
def update_product(
    product_id : int ,
    product_data : ProductUpdate,
    db:Session = Depends(get_db),
):
    product = db.query(Product).filter(
        Product.id == product_id ,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="product not found",
        )
    
    update_data = product_data.model_dump(exclude_unset=True)

    for field, value in update_data.items():
            if value is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"{field} cannot be null",
                )
    if "sku" in update_data:
        existing_product = db.query(Product).filter(
            Product.sku == update_data["sku"],
            Product.id != product_id,
        ).first()

        if existing_product:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another product already uses this SKU",
            )

    for field, value in update_data.items():
        setattr(product, field, value)

    try:
        db.commit()
        db.refresh(product)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category_id or base_unit_id",
        )

    return product
        
    

@router.delete("/{product_id}" ,
                status_code=status.HTTP_204_NO_CONTENT ,
                dependencies=[
                Depends(require_permission("products.delete"))
                ],)
def delete_product(product_id : int , db:Session= Depends(get_db)):
    product = db.query(Product).filter(
        Product.id == product_id ,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )
    
    product.is_active = False

    db.commit()

    return None


@router.patch(
    "/{product_id}/status",
    dependencies=[
                Depends(require_permission("products.manage"))
            ], 
    response_model=ProductResponse,
)
def update_product_status(
    product_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    product.is_active = is_active

    db.commit()
    db.refresh(product)

    return product


def _delete_image_file(image_url: str | None) -> None:
    """Remove a previously uploaded photo from disk (ignore if already gone)."""
    if not image_url or not image_url.startswith("/uploads/products/"):
        return
    path = PRODUCT_IMAGE_DIR / image_url.rsplit("/", 1)[-1]
    path.unlink(missing_ok=True)


def _get_active_product(product_id: int, db: Session) -> Product:
    product = db.query(Product).filter(
        Product.id == product_id,
        Product.is_active == True,
    ).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )
    return product


# UPLOAD / REPLACE PRODUCT IMAGE
@router.post(
    "/{product_id}/image",
    dependencies=[Depends(require_permission("products.manage"))],
    response_model=ProductResponse,
)
async def upload_product_image(
    product_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    product = _get_active_product(product_id, db)

    extension = IMAGE_EXTENSIONS.get(file.content_type or "")
    if extension is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be JPG, PNG, WEBP or GIF",
        )

    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be 5 MB or smaller",
        )
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image file is empty",
        )

    filename = f"{product.id}-{uuid4().hex[:12]}.{extension}"
    (PRODUCT_IMAGE_DIR / filename).write_bytes(content)

    old_url = product.image_url
    product.image_url = f"/uploads/products/{filename}"
    db.commit()
    db.refresh(product)

    _delete_image_file(old_url)

    return product


# REMOVE PRODUCT IMAGE
@router.delete(
    "/{product_id}/image",
    dependencies=[Depends(require_permission("products.manage"))],
    response_model=ProductResponse,
)
def delete_product_image(
    product_id: int,
    db: Session = Depends(get_db),
):
    product = _get_active_product(product_id, db)

    old_url = product.image_url
    product.image_url = None
    db.commit()
    db.refresh(product)

    _delete_image_file(old_url)

    return product


# ------------------------------------------------------------------
# SELLING SETUP: units + prices + flavors, edited together
# ------------------------------------------------------------------

def _selling_setup(db: Session, product: Product) -> dict:
    group = _main_price_group(db, product) if product.price_groups else None
    prices = {p.product_unit_id: p.price_usd for p in group.prices} if group else {}

    variants = sorted(
        (v for v in product.variants if v.is_active),
        key=lambda v: v.id,
    )
    stock = dict(
        db.query(StockMovement.variant_id, func.coalesce(func.sum(StockMovement.qty_base), 0))
        .filter(StockMovement.variant_id.in_([v.id for v in variants] or [0]))
        .group_by(StockMovement.variant_id)
        .all()
    )

    return {
        "units": [
            {
                "product_unit_id": pu.id,
                "unit_id": pu.unit_id,
                "factor": pu.factor,
                "price_usd": prices.get(pu.id),
            }
            for pu in sorted(product.product_units, key=lambda pu: pu.level)
        ],
        "variants": [
            {
                "id": v.id,
                "name": v.name,
                "sku": v.sku,
                "barcode": v.barcode,
                "stock_base": int(stock.get(v.id, 0)),
            }
            for v in variants
        ],
    }


@router.get(
    "/{product_id}/selling",
    response_model=SellingSetupOut,
    dependencies=[Depends(get_current_user)],
)
def get_selling_setup(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return _selling_setup(db, product)


@router.put(
    "/{product_id}/selling",
    response_model=SellingSetupOut,
)
def save_selling_setup(
    product_id: int,
    data: SellingSetupIn,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .with_for_update()
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if data.units[0].unit_id != product.base_unit_id:
        raise HTTPException(
            status_code=400,
            detail="The first selling unit must be the product's base unit",
        )

    known_units = {u.id for u in db.query(Unit).filter(Unit.id.in_([u.unit_id for u in data.units]))}
    missing = [u.unit_id for u in data.units if u.unit_id not in known_units]
    if missing:
        raise HTTPException(status_code=400, detail=f"Unit {missing[0]} not found")

    # Barcodes must not be used by another flavor (of any product)
    for v in data.variants:
        if not v.barcode:
            continue
        clash = (
            db.query(ProductVariant)
            .filter(ProductVariant.barcode == v.barcode)
            .first()
        )
        if clash and clash.id != v.id:
            owner = clash.product.name_en if clash.product else "another product"
            raise HTTPException(
                status_code=409,
                detail=f"Barcode {v.barcode} is already used by {owner} - {clash.name}",
            )

    try:
        group = _main_price_group(db, product)

        # ---------- Units ----------
        existing_units = {pu.unit_id: pu for pu in product.product_units}
        wanted_ids = {u.unit_id for u in data.units}

        # Move levels out of the way first (level is unique per product)
        for pu in existing_units.values():
            pu.level = pu.level + 50
        db.flush()

        # Remove units that are no longer sold (and their prices)
        for unit_id, pu in list(existing_units.items()):
            if unit_id not in wanted_ids:
                db.query(PriceGroupPrice).filter(PriceGroupPrice.product_unit_id == pu.id).delete()
                db.delete(pu)
                del existing_units[unit_id]
        db.flush()

        for level, unit_in in enumerate(data.units, 1):
            pu = existing_units.get(unit_in.unit_id)
            if pu is None:
                pu = ProductUnit(product_id=product.id, unit_id=unit_in.unit_id, level=level, factor=unit_in.factor)
                db.add(pu)
                db.flush()
            else:
                pu.level = level
                pu.factor = unit_in.factor

            price = (
                db.query(PriceGroupPrice)
                .filter(
                    PriceGroupPrice.price_group_id == group.id,
                    PriceGroupPrice.product_unit_id == pu.id,
                )
                .first()
            )
            if price is None:
                db.add(PriceGroupPrice(price_group_id=group.id, product_unit_id=pu.id, price_usd=unit_in.price_usd))
            else:
                price.price_usd = unit_in.price_usd
        db.flush()

        # ---------- Flavors ----------
        by_id = {v.id: v for v in product.variants}
        kept_ids = set()
        taken_skus = {v.sku for v in product.variants}

        for v_in in data.variants:
            if v_in.id is not None:
                variant = by_id.get(v_in.id)
                if variant is None:
                    raise HTTPException(status_code=400, detail=f"Flavor {v_in.id} does not belong to this product")
                variant.name = v_in.name
                variant.barcode = v_in.barcode
                variant.is_active = True
                if variant.price_group_id is None:
                    variant.price_group_id = group.id
                kept_ids.add(variant.id)
                continue

            # New flavor: reuse an inactive one with the same name, else create
            revived = next(
                (v for v in product.variants if not v.is_active and v.name.lower() == v_in.name.lower()),
                None,
            )
            if revived:
                revived.is_active = True
                revived.barcode = v_in.barcode
                revived.price_group_id = revived.price_group_id or group.id
                variant = revived
            else:
                n = len(product.variants) + 1
                sku = f"{product.sku}-V{n}"
                while sku in taken_skus or db.query(ProductVariant.id).filter(ProductVariant.sku == sku).first():
                    n += 1
                    sku = f"{product.sku}-V{n}"
                taken_skus.add(sku)
                variant = ProductVariant(
                    product_id=product.id,
                    name=v_in.name,
                    sku=sku,
                    barcode=v_in.barcode,
                    price_group_id=group.id,
                    min_stock_base=product.min_stock_base,
                )
                db.add(variant)
                db.flush()
                product.variants.append(variant)
            kept_ids.add(variant.id)

            if v_in.opening_stock > 0:
                db.add(StockMovement(
                    variant_id=variant.id,
                    qty_base=v_in.opening_stock,
                    type="adjustment",
                    note="Opening stock",
                    created_by=current_user.id,
                ))

        # Flavors removed from the form are hidden, not deleted (keeps history)
        for variant in product.variants:
            if variant.id not in kept_ids:
                variant.is_active = False

        db.commit()

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not save units and flavors. Check for duplicate barcodes or units.",
        )

    db.refresh(product)
    return _selling_setup(db, product)



# ------------------------------------------------------------------
# PRODUCT DETAIL: everything about one product for the detail page
# ------------------------------------------------------------------

def _pct(part: Decimal, whole: Decimal) -> Decimal | None:
    if not whole:
        return None
    return (part / whole * 100).quantize(Decimal("0.1"))


def _sales_summary(db: Session, variant_ids: list[int], days: int | None) -> dict:
    query = (
        db.query(
            func.count(func.distinct(Sale.id)),
            func.coalesce(func.sum(SaleItem.qty * SaleItem.factor), 0),
            func.coalesce(func.sum(SaleItem.line_total_usd), 0),
        )
        .join(Sale, Sale.id == SaleItem.sale_id)
        .filter(SaleItem.variant_id.in_(variant_ids or [0]), Sale.status == "completed")
    )
    if days is not None:
        query = query.filter(Sale.created_at >= func.now() - timedelta(days=days))
    invoices, qty, revenue = query.one()
    return {
        "days": days or 0,
        "invoices": int(invoices),
        "qty_base": int(qty),
        "revenue_usd": Decimal(revenue).quantize(Decimal("0.01")),
    }


@router.get(
    "/{product_id}/detail",
    response_model=ProductDetail,
    dependencies=[Depends(get_current_user)],
)
def get_product_detail(
    product_id: int,
    history_limit: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
):
    product = (
        db.query(Product)
        .options(
            selectinload(Product.variants),
            selectinload(Product.product_units).selectinload(ProductUnit.unit),
            selectinload(Product.price_groups).selectinload(PriceGroup.prices),
            selectinload(Product.category),
            selectinload(Product.base_unit),
        )
        .filter(Product.id == product_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    cost = Decimal(product.cost_usd)
    group = _main_price_group(db, product) if product.price_groups else None
    prices = {p.product_unit_id: Decimal(p.price_usd) for p in group.prices} if group else {}

    units = []
    for pu in sorted(product.product_units, key=lambda pu: pu.level):
        price = prices.get(pu.id)
        unit_cost = (cost * pu.factor).quantize(Decimal("0.0001"))
        profit = (price - unit_cost).quantize(Decimal("0.0001")) if price is not None else None
        units.append({
            "product_unit_id": pu.id,
            "unit": pu.unit,
            "factor": pu.factor,
            "price_usd": price,
            "cost_usd": unit_cost,
            "profit_usd": profit,
            "margin_percent": _pct(profit, price) if price is not None else None,
        })

    variant_ids = [v.id for v in product.variants]
    stock = dict(
        db.query(StockMovement.variant_id, func.coalesce(func.sum(StockMovement.qty_base), 0))
        .filter(StockMovement.variant_id.in_(variant_ids or [0]))
        .group_by(StockMovement.variant_id)
        .all()
    )
    variants = []
    for v in sorted(product.variants, key=lambda v: (not v.is_active, v.id)):
        qty = int(stock.get(v.id, 0))
        variants.append({
            "id": v.id,
            "name": v.name,
            "sku": v.sku,
            "barcode": v.barcode,
            "image_url": v.image_url,
            "is_active": v.is_active,
            "stock_base": qty,
            "min_stock_base": v.min_stock_base,
            "low_stock": v.is_active and qty <= v.min_stock_base,
        })

    names = {v.id: v.name for v in product.variants}
    history = (
        db.query(StockMovement, User.full_name)
        .outerjoin(User, User.id == StockMovement.created_by)
        .filter(StockMovement.variant_id.in_(variant_ids or [0]))
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
        .limit(history_limit)
        .all()
    )

    return {
        "product": product,
        "category": product.category,
        "base_unit": product.base_unit,
        "units": units,
        "variants": variants,
        "total_stock_base": sum(v["stock_base"] for v in variants if v["is_active"]),
        "sales_30_days": _sales_summary(db, variant_ids, 30),
        "sales_all_time": _sales_summary(db, variant_ids, None),
        "stock_history": [
            {
                "id": m.id,
                "created_at": m.created_at,
                "variant_name": names.get(m.variant_id, "?"),
                "type": m.type,
                "qty_base": m.qty_base,
                "note": m.note,
                "user_name": user_name,
            }
            for m, user_name in history
        ],
    }
