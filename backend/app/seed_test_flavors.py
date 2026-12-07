"""
Add test flavors so the POS flavor picker can be tried out.

Run from the backend folder:
    venv/bin/python -m app.seed_test_flavors

Safe to run more than once: anything that already exists is skipped.
"""

from decimal import Decimal

import app.models  # noqa: F401  (registers all models)
from app.core.database import SessionLocal
from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.stock_movement import StockMovement
from app.models.unit import Unit
from app.models.user import User


TEST_STOCK = 120  # base units (cans / packs / bags) per new flavor

# Rename existing records so "size" lives on the product and "flavor" on the variant.
RENAMES = {
    # sku: (new product name_en, new product name_km or None, {old variant name: new})
    "DRK001": ("Coca-Cola 330ml", None, {"330ml": "Original"}),
    "DRK002": ("Sting Energy 250ml", None, {"250ml": "Strawberry"}),
}

# product sku -> flavors to add
NEW_FLAVORS = {
    "DRK001": ["Zero", "Cherry", "Vanilla"],
    "DRK002": ["Gold Rush", "Mango"],
    "NOD001": ["Chicken", "Tom Yum Shrimp", "Pork"],
    "SNK001": ["BBQ", "Sour Cream & Onion", "Seaweed"],
}


def unit_by_name(db, name_en: str) -> Unit:
    unit = db.query(Unit).filter(Unit.name_en == name_en).first()
    if unit is None:
        raise SystemExit(f"Unit '{name_en}' not found")
    return unit


def next_barcode(db) -> str:
    """Test barcodes start with 2 so they never clash with real ones."""
    last = (
        db.query(ProductVariant.barcode)
        .filter(ProductVariant.barcode.like("2%"))
        .order_by(ProductVariant.barcode.desc())
        .first()
    )
    return str(int(last[0]) + 1) if last else "200000000001"


def add_flavor(db, product: Product, name: str, price_group_id: int, admin_id: int):
    exists = (
        db.query(ProductVariant)
        .filter(ProductVariant.product_id == product.id, ProductVariant.name == name)
        .first()
    )
    if exists:
        print(f"  skip   {product.name_en} - {name} (exists)")
        return

    count = db.query(ProductVariant).filter(ProductVariant.product_id == product.id).count()
    variant = ProductVariant(
        product_id=product.id,
        name=name,
        sku=f"{product.sku}-V{count + 1}",
        barcode=next_barcode(db),
        price_group_id=price_group_id,
    )
    db.add(variant)
    db.flush()

    db.add(StockMovement(
        variant_id=variant.id,
        qty_base=TEST_STOCK,
        type="adjustment",
        note="Test stock for POS flavor testing",
        created_by=admin_id,
    ))
    print(f"  added  {product.name_en} - {name}  barcode {variant.barcode}")


def main():
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.username == "admin").first() or db.query(User).first()

        # 1. Rename size-as-flavor records
        for sku, (name_en, name_km, variant_renames) in RENAMES.items():
            product = db.query(Product).filter(Product.sku == sku).first()
            if not product:
                continue
            product.name_en = name_en
            if name_km:
                product.name_km = name_km
            for variant in product.variants:
                if variant.name in variant_renames:
                    variant.name = variant_renames[variant.name]

        # 2. New product: Coca-Cola 250ml (Can / Carton of 24)
        if not db.query(Product).filter(Product.sku == "DRK003").first():
            coke330 = db.query(Product).filter(Product.sku == "DRK001").one()
            can = unit_by_name(db, "Can")
            carton = unit_by_name(db, "Carton")

            coke250 = Product(
                sku="DRK003",
                name_en="Coca-Cola 250ml",
                name_km="កូកាកូឡា 250ml",
                category_id=coke330.category_id,
                base_unit_id=can.id,
                cost_usd=Decimal("0.30"),
            )
            db.add(coke250)
            db.flush()

            pu_can = ProductUnit(product_id=coke250.id, unit_id=can.id, level=1, factor=1)
            pu_carton = ProductUnit(product_id=coke250.id, unit_id=carton.id, level=2, factor=24)
            db.add_all([pu_can, pu_carton])
            db.flush()

            group = PriceGroup(product_id=coke250.id, name="250ml")
            db.add(group)
            db.flush()
            db.add_all([
                PriceGroupPrice(price_group_id=group.id, product_unit_id=pu_can.id, price_usd=Decimal("0.40")),
                PriceGroupPrice(price_group_id=group.id, product_unit_id=pu_carton.id, price_usd=Decimal("6.50")),
            ])
            db.flush()
            NEW_FLAVORS["DRK003"] = ["Original", "Zero", "Lime"]
            print("  added  product Coca-Cola 250ml")

        # 3. Flavors, all sharing the product's existing price group
        for sku, flavors in NEW_FLAVORS.items():
            product = db.query(Product).filter(Product.sku == sku).first()
            if not product:
                print(f"  skip   product {sku} not found")
                continue
            group_id = next(
                (v.price_group_id for v in product.variants if v.price_group_id),
                product.price_groups[0].id if product.price_groups else None,
            )
            if group_id is None:
                print(f"  skip   {product.name_en}: no price group")
                continue
            for flavor in flavors:
                add_flavor(db, product, flavor, group_id, admin.id)

        db.commit()
        print("Done.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
