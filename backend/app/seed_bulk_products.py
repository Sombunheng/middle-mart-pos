"""
Add 30 categories and 100 sellable products for testing the POS.

Every product gets:
  - selling units (e.g. Can -> Carton of 24)
  - one price group with a price for every unit
  - one or more flavors (variants) with barcodes
  - starting stock for each flavor

Run from the backend folder:
    venv/bin/python -m app.seed_bulk_products

Safe to run more than once: categories / products that already exist
(matched by English name / SKU) are skipped.
"""

from decimal import ROUND_HALF_UP, Decimal

import app.models  # noqa: F401  (registers all models)
from app.core.database import SessionLocal
from app.models.category import Category
from app.models.price_group import PriceGroup
from app.models.price_group_price import PriceGroupPrice
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.stock_movement import StockMovement
from app.models.unit import Unit
from app.models.user import User


START_STOCK = 200  # base units per flavor
COST_RATIO = Decimal("0.75")  # cost = 75% of the base-unit price
BULK_DISCOUNT = Decimal("0.92")  # bigger units are ~8% cheaper per piece
BARCODE_START = 300000000001  # seed barcodes start with 3


# (code, name_en, name_km, products)
# product = (name_en, name_km, base unit, base price $, [(bigger unit, factor)], [flavors])
CATALOG = [
    ("FRU", "Fresh Fruits", "ផ្លែឈើស្រស់", [
        ("Banana", "ចេក", "Kilogram", "1.20", [], ["Regular"]),
        ("Mango", "ស្វាយ", "Kilogram", "2.00", [], ["Keo Romeat", "Green"]),
        ("Apple", "ប៉ោម", "Kilogram", "3.50", [], ["Red", "Green"]),
        ("Orange", "ក្រូច", "Kilogram", "2.80", [], ["Regular"]),
    ]),
    ("VEG", "Fresh Vegetables", "បន្លែស្រស់", [
        ("Tomato", "ប៉េងប៉ោះ", "Kilogram", "1.50", [], ["Regular"]),
        ("Cabbage", "ស្ពៃក្តោប", "Piece", "0.90", [], ["Regular"]),
        ("Carrot", "ការ៉ុត", "Kilogram", "1.30", [], ["Regular"]),
    ]),
    ("MEA", "Meat", "សាច់", [
        ("Pork Belly", "សាច់ជ្រូកបីជាន់", "Kilogram", "7.50", [], ["Regular"]),
        ("Chicken Breast", "សាច់ទ្រូងមាន់", "Kilogram", "5.80", [], ["Regular"]),
        ("Beef Sirloin", "សាច់គោ", "Kilogram", "11.00", [], ["Regular"]),
    ]),
    ("SEA", "Seafood", "អាហារសមុទ្រ", [
        ("Shrimp", "បង្គា", "Kilogram", "12.00", [], ["Medium", "Large"]),
        ("Squid", "មឹក", "Kilogram", "9.00", [], ["Regular"]),
        ("Salmon Fillet", "សាច់ត្រីសាលម៉ុន", "Pack", "6.50", [], ["Regular"]),
    ]),
    ("EGG", "Eggs", "ពង", [
        ("Chicken Eggs", "ពងមាន់", "Piece", "0.15", [("Dozen", 12), ("Carton", 30)], ["Regular"]),
        ("Duck Eggs", "ពងទា", "Piece", "0.20", [("Dozen", 12)], ["Regular"]),
        ("Salted Duck Eggs", "ពងទាប្រៃ", "Pack", "1.80", [], ["Regular"]),
    ]),
    ("COF", "Coffee & Tea", "កាហ្វេ និងតែ", [
        ("Instant Coffee 3in1", "កាហ្វេ 3in1", "Pack", "0.25", [("Box", 20)], ["Original", "Strong", "Mocha"]),
        ("Ground Coffee 500g", "កាហ្វេម្សៅ 500g", "Bag", "6.00", [], ["Robusta", "Arabica"]),
        ("Green Tea Bags", "តែបៃតង", "Box", "2.50", [("Carton", 12)], ["Regular", "Jasmine"]),
        ("Iced Lemon Tea 500ml", "តែក្រូចឆ្មារ 500ml", "Bottle", "0.70", [("Carton", 24)], ["Lemon", "Peach"]),
    ]),
    ("JUI", "Juices", "ទឹកផ្លែឈើ", [
        ("Orange Juice 1L", "ទឹកក្រូច 1L", "Bottle", "2.60", [("Carton", 12)], ["Regular", "No Sugar"]),
        ("Mixed Fruit Juice 250ml", "ទឹកផ្លែឈើចម្រុះ 250ml", "Box", "0.55", [("Pack", 6), ("Carton", 24)], ["Mixed", "Apple", "Grape"]),
        ("Coconut Water 350ml", "ទឹកដូង 350ml", "Can", "0.80", [("Carton", 24)], ["Regular"]),
    ]),
    ("ENE", "Energy Drinks", "ភេសជ្ជៈប៉ូវកម្លាំង", [
        ("Energy Drink 250ml", "ភេសជ្ជៈប៉ូវកម្លាំង 250ml", "Can", "0.60", [("Pack", 6), ("Carton", 24)], ["Original", "Sugar Free"]),
        ("Sports Drink 500ml", "ភេសជ្ជៈកីឡា 500ml", "Bottle", "0.75", [("Carton", 24)], ["Blue", "Orange", "Lemon Lime"]),
        ("Energy Shot 150ml", "ភេសជ្ជៈប៉ូវកម្លាំង 150ml", "Bottle", "0.45", [("Carton", 50)], ["Regular"]),
    ]),
    ("WAT", "Water", "ទឹកសុទ្ធ", [
        ("Drinking Water 500ml", "ទឹកសុទ្ធ 500ml", "Bottle", "0.25", [("Pack", 6), ("Carton", 24)], ["Regular"]),
        ("Drinking Water 1.5L", "ទឹកសុទ្ធ 1.5L", "Bottle", "0.50", [("Pack", 6)], ["Regular"]),
        ("Sparkling Water 330ml", "ទឹកសូដា 330ml", "Can", "0.65", [("Carton", 24)], ["Plain", "Lemon"]),
        ("Mineral Water 20L", "ទឹកសុទ្ធ 20L", "Bottle", "1.50", [], ["Regular"]),
    ]),
    ("BEE", "Beer & Wine", "ស្រាបៀរ និងស្រាទំពាំងបាយជូរ", [
        ("Lager Beer 330ml", "ស្រាបៀរ 330ml", "Can", "0.70", [("Pack", 6), ("Carton", 24)], ["Regular", "Light"]),
        ("Black Beer 330ml", "ស្រាបៀរខ្មៅ 330ml", "Can", "0.85", [("Carton", 24)], ["Regular"]),
        ("Red Wine 750ml", "ស្រាទំពាំងបាយជូរក្រហម 750ml", "Bottle", "9.50", [("Carton", 6)], ["Cabernet", "Merlot"]),
    ]),
    ("CER", "Breakfast Cereals", "ធញ្ញជាតិពេលព្រឹក", [
        ("Corn Flakes 300g", "ធញ្ញជាតិពោត 300g", "Box", "3.20", [], ["Original", "Honey"]),
        ("Rolled Oats 800g", "អូត 800g", "Bag", "4.10", [], ["Regular"]),
        ("Choco Rings 330g", "ធញ្ញជាតិសូកូឡា 330g", "Box", "3.60", [], ["Chocolate"]),
    ]),
    ("BIS", "Biscuits & Cookies", "នំប៊ីស្គីត", [
        ("Cream Crackers 300g", "នំក្រែកឃឺ 300g", "Pack", "1.40", [("Carton", 20)], ["Original", "Wheat"]),
        ("Butter Cookies Tin", "នំខូគីប៊ឺ", "Box", "5.50", [], ["Regular"]),
        ("Wafer Sticks 150g", "នំវ៉ាហ្វឺ 150g", "Pack", "0.90", [("Box", 12)], ["Chocolate", "Strawberry", "Vanilla"]),
        ("Sandwich Cookies 133g", "នំខូគីស៊ែនវិច 133g", "Pack", "0.80", [("Box", 12)], ["Chocolate", "Vanilla"]),
    ]),
    ("CHO", "Chocolate & Candy", "សូកូឡា និងស្ករគ្រាប់", [
        ("Milk Chocolate Bar 100g", "សូកូឡាទឹកដោះគោ 100g", "Piece", "1.50", [("Box", 24)], ["Milk", "Dark", "Hazelnut"]),
        ("Gummy Candy 80g", "ស្ករគ្រាប់ជ័រ 80g", "Pack", "0.70", [("Box", 12)], ["Fruit Mix", "Sour"]),
        ("Mint Candy 30g", "ស្ករគ្រាប់មីន 30g", "Pack", "0.40", [("Box", 24)], ["Peppermint", "Spearmint"]),
    ]),
    ("SAU", "Sauces", "ទឹកជ្រលក់", [
        ("Fish Sauce 700ml", "ទឹកត្រី 700ml", "Bottle", "1.60", [("Carton", 12)], ["Regular"]),
        ("Soy Sauce 600ml", "ទឹកស៊ីអ៊ីវ 600ml", "Bottle", "1.30", [("Carton", 12)], ["Light", "Dark"]),
        ("Oyster Sauce 500g", "ទឹកប្រេងខ្យង 500g", "Bottle", "1.90", [("Carton", 12)], ["Regular"]),
        ("Chili Sauce 300ml", "ទឹកម្ទេស 300ml", "Bottle", "1.10", [("Carton", 24)], ["Hot", "Sweet"]),
    ]),
    ("OIL", "Cooking Oil", "ប្រេងឆា", [
        ("Soybean Oil 1L", "ប្រេងសណ្តែក 1L", "Bottle", "2.40", [("Carton", 12)], ["Regular"]),
        ("Palm Oil 5L", "ប្រេងដូង 5L", "Bottle", "8.50", [], ["Regular"]),
        ("Olive Oil 500ml", "ប្រេងអូលីវ 500ml", "Bottle", "6.80", [], ["Extra Virgin", "Pure"]),
    ]),
    ("SPI", "Spices & Seasoning", "គ្រឿងទេស", [
        ("Black Pepper 100g", "ម្រេចខ្មៅ 100g", "Pack", "2.20", [], ["Ground", "Whole"]),
        ("Chicken Powder 225g", "ម្សៅស៊ុបមាន់ 225g", "Pack", "1.50", [("Carton", 24)], ["Regular"]),
        ("MSG 454g", "ប៊ីចេង 454g", "Pack", "1.20", [("Carton", 24)], ["Regular"]),
        ("Curry Powder 50g", "ម្សៅការី 50g", "Pack", "0.90", [], ["Mild", "Hot"]),
    ]),
    ("SUG", "Sugar & Salt", "ស្ករ និងអំបិល", [
        ("White Sugar 1kg", "ស្ករស 1kg", "Bag", "1.10", [("Carton", 20)], ["Regular"]),
        ("Palm Sugar 500g", "ស្ករត្នោត 500g", "Pack", "1.80", [], ["Regular"]),
        ("Iodized Salt 500g", "អំបិលអ៊ីយ៉ូត 500g", "Bag", "0.35", [("Carton", 40)], ["Regular"]),
    ]),
    ("FLO", "Flour & Baking", "ម្សៅ និងគ្រឿងធ្វើនំ", [
        ("Wheat Flour 1kg", "ម្សៅស្រូវសាលី 1kg", "Bag", "1.40", [("Carton", 10)], ["All Purpose", "Bread"]),
        ("Rice Flour 500g", "ម្សៅអង្ករ 500g", "Bag", "0.90", [], ["Regular", "Glutinous"]),
        ("Baking Powder 100g", "ម្សៅដំបែ 100g", "Pack", "0.80", [], ["Regular"]),
    ]),
    ("BAB", "Baby Care", "ផលិតផលទារក", [
        ("Baby Diapers M", "កន្ទបទារក M", "Pack", "9.50", [("Carton", 4)], ["Tape", "Pants"]),
        ("Baby Wipes 80pcs", "ក្រដាសសើមទារក 80សន្លឹក", "Pack", "1.90", [("Carton", 12)], ["Unscented", "Aloe"]),
        ("Infant Formula 400g", "ទឹកដោះគោម្សៅទារក 400g", "Can", "12.50", [], ["Stage 1", "Stage 2"]),
    ]),
    ("PET", "Pet Supplies", "សម្ភារៈសត្វចិញ្ចឹម", [
        ("Dry Dog Food 1.5kg", "ចំណីឆ្កែ 1.5kg", "Bag", "6.90", [], ["Beef", "Chicken"]),
        ("Cat Food Pouch 85g", "ចំណីឆ្មា 85g", "Pack", "0.75", [("Box", 12)], ["Tuna", "Salmon", "Chicken"]),
        ("Cat Litter 5L", "ខ្សាច់ឆ្មា 5L", "Bag", "4.50", [], ["Lavender", "Unscented"]),
    ]),
    ("CLE", "Cleaning Supplies", "សម្ភារៈសម្អាត", [
        ("Dishwashing Liquid 750ml", "ទឹកលាងចាន 750ml", "Bottle", "1.60", [("Carton", 12)], ["Lemon", "Lime"]),
        ("Floor Cleaner 1L", "ទឹកជូតការ៉ូ 1L", "Bottle", "2.10", [("Carton", 12)], ["Floral", "Pine"]),
        ("Glass Cleaner 500ml", "ទឹកជូតកញ្ចក់ 500ml", "Bottle", "1.80", [], ["Regular"]),
        ("Sponge Scourer", "អេប៉ុងលាងចាន", "Pack", "0.60", [("Box", 24)], ["Regular"]),
    ]),
    ("LAU", "Laundry", "សាប៊ូបោកខោអាវ", [
        ("Laundry Powder 3kg", "ម្សៅសាប៊ូ 3kg", "Bag", "5.90", [("Carton", 4)], ["Regular", "Sakura"]),
        ("Liquid Detergent 2L", "សាប៊ូរាវបោកខោអាវ 2L", "Bottle", "6.20", [], ["Regular", "Color Care"]),
        ("Fabric Softener 1.8L", "ទឹកក្រអូបខោអាវ 1.8L", "Bag", "3.40", [("Carton", 6)], ["Blue", "Pink"]),
    ]),
    ("PAP", "Paper & Tissue", "ក្រដាស និងក្រដាសអនាម័យ", [
        ("Toilet Paper 10 Rolls", "ក្រដាសអនាម័យ 10ដុំ", "Pack", "3.80", [("Carton", 6)], ["Regular"]),
        ("Facial Tissue Box", "ក្រដាសជូតមុខ", "Box", "0.95", [("Carton", 24)], ["Regular"]),
        ("Kitchen Towel 2 Rolls", "ក្រដាសផ្ទះបាយ 2ដុំ", "Pack", "1.70", [("Carton", 12)], ["Regular"]),
    ]),
    ("ORA", "Oral Care", "ថែរក្សាមាត់ធ្មេញ", [
        ("Toothpaste 160g", "ថ្នាំដុសធ្មេញ 160g", "Box", "1.90", [("Carton", 36)], ["Fresh Mint", "Whitening", "Herbal"]),
        ("Toothbrush", "ច្រាសដុសធ្មេញ", "Piece", "0.90", [("Box", 12)], ["Soft", "Medium"]),
        ("Mouthwash 500ml", "ទឹកខ្ពុរមាត់ 500ml", "Bottle", "3.90", [], ["Cool Mint", "Green Tea"]),
    ]),
    ("HAI", "Hair Care", "ថែរក្សាសក់", [
        ("Shampoo 340ml", "សាប៊ូកក់សក់ 340ml", "Bottle", "3.60", [("Carton", 12)], ["Anti-Dandruff", "Smooth", "Herbal"]),
        ("Conditioner 320ml", "ក្រែមបន្ទន់សក់ 320ml", "Bottle", "3.80", [], ["Smooth", "Repair"]),
        ("Hair Gel 150ml", "ជែលលាបសក់ 150ml", "Bottle", "2.20", [], ["Strong Hold"]),
    ]),
    ("SKI", "Skin Care", "ថែរក្សាស្បែក", [
        ("Body Lotion 400ml", "ឡេលាបខ្លួន 400ml", "Bottle", "4.50", [], ["Aloe", "Whitening"]),
        ("Facial Wash 100g", "សាប៊ូលាងមុខ 100g", "Piece", "3.20", [], ["Oil Control", "Moisture"]),
        ("Sunscreen SPF50 50ml", "ឡេការពារកម្តៅថ្ងៃ SPF50 50ml", "Bottle", "6.50", [], ["Regular"]),
        ("Bath Soap 90g", "សាប៊ូដុំ 90g", "Piece", "0.60", [("Pack", 4), ("Carton", 72)], ["Fresh", "Rose", "Charcoal"]),
    ]),
    ("HEA", "Health & Medicine", "សុខភាព និងឱសថ", [
        ("Paracetamol 500mg", "ប៉ារ៉ាសេតាម៉ុល 500mg", "Pack", "0.80", [("Box", 10)], ["Regular"]),
        ("Vitamin C 1000mg", "វីតាមីន C 1000mg", "Bottle", "5.50", [], ["Orange", "Lemon"]),
        ("Adhesive Bandages", "បង់បិទរបួស", "Box", "1.20", [], ["Regular"]),
        ("Face Masks 50pcs", "ម៉ាស់ 50សន្លឹក", "Box", "2.50", [("Carton", 40)], ["Blue", "White"]),
    ]),
    ("STA", "Stationery", "សម្ភារៈការិយាល័យ", [
        ("Ballpoint Pen", "ប៊ិច", "Piece", "0.25", [("Box", 12)], ["Blue", "Black", "Red"]),
        ("Notebook A5 96 Pages", "សៀវភៅ A5 96ទំព័រ", "Piece", "0.80", [("Pack", 10)], ["Lined", "Plain"]),
        ("A4 Paper 500 Sheets", "ក្រដាស A4 500សន្លឹក", "Pack", "4.20", [("Box", 5)], ["70gsm", "80gsm"]),
    ]),
    ("KIT", "Kitchenware", "ឧបករណ៍ផ្ទះបាយ", [
        ("Plastic Wrap 30m", "ថង់ប្លាស្ទិករុំម្ហូប 30m", "Box", "1.90", [], ["Regular"]),
        ("Aluminium Foil 7.5m", "ក្រដាសអាលុយមីញ៉ូម 7.5m", "Box", "2.10", [], ["Regular"]),
        ("Garbage Bags Large", "ថង់សំរាមធំ", "Pack", "1.50", [("Carton", 24)], ["Black"]),
        ("Disposable Chopsticks 50 Pairs", "ចង្កឹះប្រើម្តង 50គូ", "Pack", "0.90", [], ["Regular"]),
    ]),
    ("ICE", "Ice Cream", "ការ៉េម", [
        ("Ice Cream Tub 1L", "ការ៉េមប្រអប់ 1L", "Box", "4.90", [], ["Vanilla", "Chocolate", "Durian"]),
        ("Ice Cream Cone", "ការ៉េមកោន", "Piece", "0.90", [("Box", 24)], ["Chocolate", "Strawberry", "Cookies & Cream"]),
        ("Ice Pop Stick", "ការ៉េមដំបង", "Piece", "0.40", [("Box", 40)], ["Mango", "Coconut", "Taro"]),
    ]),
]


def money4(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def money2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def next_barcode(db) -> int:
    last = (
        db.query(ProductVariant.barcode)
        .filter(ProductVariant.barcode.like("3%"))
        .order_by(ProductVariant.barcode.desc())
        .first()
    )
    return int(last[0]) + 1 if last else BARCODE_START


def main():
    product_count = sum(len(products) for *_, products in CATALOG)
    assert len(CATALOG) == 30, f"expected 30 categories, got {len(CATALOG)}"
    assert product_count == 100, f"expected 100 products, got {product_count}"

    db = SessionLocal()
    try:
        admin = (
            db.query(User).filter(User.username == "admin").first()
            or db.query(User).first()
        )
        units = {u.name_en: u for u in db.query(Unit).all()}
        barcode = next_barcode(db)

        added_categories = added_products = added_variants = 0

        for code, cat_en, cat_km, products in CATALOG:
            category = db.query(Category).filter(Category.name_en == cat_en).first()
            if category is None:
                category = Category(name_en=cat_en, name_km=cat_km)
                db.add(category)
                db.flush()
                added_categories += 1

            for index, (name_en, name_km, base_name, base_price, bigger, flavors) in enumerate(products, 1):
                sku = f"{code}{index:03d}"
                if db.query(Product).filter(Product.sku == sku).first():
                    continue

                base_unit = units[base_name]
                base_price = Decimal(base_price)

                product = Product(
                    sku=sku,
                    name_en=name_en,
                    name_km=name_km,
                    category_id=category.id,
                    base_unit_id=base_unit.id,
                    cost_usd=money4(base_price * COST_RATIO),
                    min_stock_base=10,
                )
                db.add(product)
                db.flush()

                # Selling units: base first, then bigger packs
                product_units = [(ProductUnit(
                    product_id=product.id, unit_id=base_unit.id, level=1, factor=1,
                ), base_price)]
                for level, (unit_name, factor) in enumerate(bigger, 2):
                    product_units.append((ProductUnit(
                        product_id=product.id,
                        unit_id=units[unit_name].id,
                        level=level,
                        factor=factor,
                    ), money2(base_price * factor * BULK_DISCOUNT)))
                db.add_all(pu for pu, _ in product_units)
                db.flush()

                group = PriceGroup(product_id=product.id, name="Standard")
                db.add(group)
                db.flush()
                db.add_all(
                    PriceGroupPrice(
                        price_group_id=group.id,
                        product_unit_id=pu.id,
                        price_usd=price,
                    )
                    for pu, price in product_units
                )

                for v_index, flavor in enumerate(flavors, 1):
                    variant = ProductVariant(
                        product_id=product.id,
                        name=flavor,
                        sku=f"{sku}-V{v_index}",
                        barcode=str(barcode),
                        price_group_id=group.id,
                        min_stock_base=10,
                    )
                    barcode += 1
                    db.add(variant)
                    db.flush()

                    db.add(StockMovement(
                        variant_id=variant.id,
                        qty_base=START_STOCK,
                        type="adjustment",
                        note="Opening stock (seed)",
                        created_by=admin.id,
                    ))
                    added_variants += 1

                added_products += 1

        db.commit()
        print(
            f"Done. Added {added_categories} categories, "
            f"{added_products} products, {added_variants} flavors."
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
