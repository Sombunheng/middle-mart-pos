
from decimal import Decimal
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import hash_password

# Models
from app.models.role import Role
from app.models.user import User
from app.models.category import Category
from app.models.unit import Unit
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.product_variant import ProductVariant
from app.models.supplier import Supplier
from app.models.purchase import Purchase
from app.models.purchase_item import PurchaseItem
from app.models.customer import Customer
from app.models.shift import Shift
from app.models.sale import Sale
from app.models.sale_item import SaleItem
from app.models.payment import Payment
from app.models.customer_ledger import CustomerLedger
from app.models.exchange_rate import ExchangeRate
from app.models.stock_movement import StockMovement


RATE = Decimal("4100.00")


def seed_database():
    db: Session = SessionLocal()

    try:
        # Prevent accidental duplicate demo data.
        if db.query(Role).first():
            raise RuntimeError(
                "Database is not empty. Run reset_database.py first."
            )

        now = datetime.now(timezone.utc)

        # =====================================
        # 1. ROLES
        # =====================================

        admin_role = Role(name="admin")
        manager_role = Role(name="manager")
        cashier_role = Role(name="cashier")

        db.add_all([admin_role, manager_role, cashier_role])
        db.flush()

        # =====================================
        # 2. USERS
        # =====================================

        admin = User(
            username="admin",
            password_hash=hash_password("heng"),
            full_name="System Administrator",
            role_id=admin_role.id,
            is_active=True,
        )

        manager = User(
            username="manager",
            password_hash=hash_password("Manager123!"),
            full_name="Store Manager",
            role_id=manager_role.id,
            is_active=True,
        )

        cashier = User(
            username="cashier",
            password_hash=hash_password("Cashier123!"),
            full_name="Store Cashier",
            role_id=cashier_role.id,
            is_active=True,
        )

        db.add_all([admin, manager, cashier])
        db.flush()

        # =====================================
        # 3. CATEGORIES
        # =====================================

        category_data = [
            ("Drinks", "ភេសជ្ជៈ"),
            ("Snacks", "អាហារសម្រន់"),
            ("Noodles", "មី"),
            ("Rice", "អង្ករ"),
            ("Cooking Ingredients", "គ្រឿងផ្សំធ្វើម្ហូប"),
            ("Household", "សម្ភារៈប្រើប្រាស់ក្នុងផ្ទះ"),
            ("Personal Care", "សម្ភារៈថែរក្សាផ្ទាល់ខ្លួន"),
            ("Dairy Products", "ផលិតផលទឹកដោះគោ"),
            ("Frozen Food", "អាហារក្លាសេ"),
            ("Canned Food", "អាហារកំប៉ុង"),
            ("Bakery", "ផលិតផលនំ"),
            ("Other", "ផ្សេងៗ"),
        ]

        categories = {}

        for name_en, name_km in category_data:
            category = Category(
                name_en=name_en,
                name_km=name_km,
            )
            db.add(category)
            categories[name_en] = category

        # =====================================
        # 4. UNITS
        # =====================================

        unit_data = [
            ("Piece", "ដុំ"),
            ("Can", "កំប៉ុង"),
            ("Bottle", "ដប"),
            ("Pack", "កញ្ចប់"),
            ("Box", "ប្រអប់"),
            ("Carton", "កេស"),
            ("Bag", "ថង់"),
            ("Kilogram", "គីឡូក្រាម"),
            ("Gram", "ក្រាម"),
            ("Liter", "លីត្រ"),
            ("Dozen", "ឡូ"),
        ]

        units = {}

        for name_en, name_km in unit_data:
            unit = Unit(name_en=name_en, name_km=name_km)
            db.add(unit)
            units[name_en] = unit

        db.flush()

        # =====================================
        # 5. EXCHANGE RATE
        # =====================================

        exchange_rate = ExchangeRate(
            usd_to_khr=RATE,
            created_by=admin.id,
            effective_at=now,
        )

        db.add(exchange_rate)

        # =====================================
        # 6. CUSTOMERS
        # =====================================

        customers = [
            Customer(
                name="Dara",
                phone="012345678",
                address="Phnom Penh",
                location="Phnom Penh",
                bank_name="ABA",
                credit_limit_usd=Decimal("500.00"),
                is_active=True,
            ),
            Customer(
                name="Sokha",
                phone="098765432",
                address="Sen Sok",
                location="Phnom Penh",
                bank_name="ACLEDA",
                credit_limit_usd=Decimal("300.00"),
                is_active=True,
            ),
            Customer(
                name="Vanna",
                phone="011223344",
                address="Toul Kork",
                location="Phnom Penh",
                credit_limit_usd=Decimal("200.00"),
                is_active=True,
            ),
            Customer(
                name="Chenda",
                phone="096112233",
                address="Meanchey",
                location="Phnom Penh",
                bank_name="ABA",
                credit_limit_usd=Decimal("100.00"),
                is_active=True,
            ),
            Customer(
                name="Walk-in Customer",
                phone=None,
                address=None,
                location=None,
                credit_limit_usd=Decimal("0.00"),
                is_active=True,
            ),
        ]

        db.add_all(customers)
        db.flush()

        # =====================================
        # 7. SUPPLIERS
        # =====================================

        suppliers = [
            Supplier(
                name="Cambodia Beverage Supplier",
                phone="012111111",
                address="Phnom Penh",
            ),
            Supplier(
                name="Food Distribution Co.",
                phone="012222222",
                address="Phnom Penh",
            ),
            Supplier(
                name="General Wholesale",
                phone="012333333",
                address="Kandal",
            ),
        ]

        db.add_all(suppliers)
        db.flush()

        # =====================================
        # 8. PRODUCTS
        # =====================================

        product_data = [
            {
                "sku": "DRK001",
                "name_en": "Coca Cola",
                "name_km": "កូកាកូឡា",
                "category": "Drinks",
                "unit": "Can",
                "cost": "0.2500",
                "price": "0.4000",
                "carton_price": "9.0000",
                "min_stock": 20,
                "variant": "330ml",
                "barcode": "100000000001",
            },
            {
                "sku": "DRK002",
                "name_en": "Sting Energy",
                "name_km": "ស្ទីង",
                "category": "Drinks",
                "unit": "Can",
                "cost": "0.3000",
                "price": "0.5000",
                "carton_price": "11.0000",
                "min_stock": 20,
                "variant": "250ml",
                "barcode": "100000000002",
            },
            {
                "sku": "NOD001",
                "name_en": "Instant Noodles",
                "name_km": "មីកញ្ចប់",
                "category": "Noodles",
                "unit": "Pack",
                "cost": "0.2000",
                "price": "0.3000",
                "carton_price": "6.0000",
                "min_stock": 30,
                "variant": "Original",
                "barcode": "100000000003",
            },
            {
                "sku": "SNK001",
                "name_en": "Potato Chips",
                "name_km": "ដំឡូងបំពង",
                "category": "Snacks",
                "unit": "Pack",
                "cost": "0.3500",
                "price": "0.5000",
                "carton_price": "10.0000",
                "min_stock": 15,
                "variant": "Original Flavor",
                "barcode": "100000000004",
            },
            {
                "sku": "RIC001",
                "name_en": "Jasmine Rice",
                "name_km": "អង្ករផ្កាម្លិះ",
                "category": "Rice",
                "unit": "Bag",
                "cost": "20.0000",
                "price": "25.0000",
                "carton_price": "25.0000",
                "min_stock": 5,
                "variant": "5kg",
                "barcode": "100000000005",
            },
        ]

        products = []
        variants = []
        product_units = []

        for item in product_data:
            product = Product(
                sku=item["sku"],
                name_en=item["name_en"],
                name_km=item["name_km"],
                category_id=categories[item["category"]].id,
                base_unit_id=units[item["unit"]].id,
                cost_usd=Decimal(item["cost"]),
                min_stock_base=item["min_stock"],
                is_active=True,
            )

            db.add(product)
            db.flush()

            products.append(product)

            variant = ProductVariant(
                product_id=product.id,
                name=item["variant"],
                sku=f'{item["sku"]}-V1',
                barcode=item["barcode"],
                min_stock_base=item["min_stock"],
                is_active=True,
            )

            db.add(variant)
            db.flush()

            variants.append(variant)

            # Base unit: level 1, factor 1
            base_product_unit = ProductUnit(
                product_id=product.id,
                unit_id=units[item["unit"]].id,
                level=1,
                factor=1,
                barcode=None,
                price_usd=Decimal(item["price"]),
            )

            db.add(base_product_unit)
            product_units.append(base_product_unit)

            # Carton / larger package: level 2
            if item["unit"] in ["Can", "Pack"]:
                carton_unit = ProductUnit(
                    product_id=product.id,
                    unit_id=units["Carton"].id,
                    level=2,
                    factor=24,
                    barcode=None,
                    price_usd=Decimal(item["carton_price"]),
                )

                db.add(carton_unit)
                product_units.append(carton_unit)

        db.flush()

        # =====================================
        # 9. SHIFTS
        # =====================================

        shift = Shift(
            cashier_id=cashier.id,
            opened_at=now,
            opening_cash_usd=Decimal("100.00"),
            opening_cash_khr=Decimal("200000.00"),
        )

        db.add(shift)
        db.flush()

        # =====================================
        # 10. PURCHASES
        # =====================================

        purchase = Purchase(
            supplier_id=suppliers[0].id,
            total_usd=Decimal("100.00"),
            created_by=admin.id,
            created_at=now,
        )

        db.add(purchase)
        db.flush()

        purchase_items = [
            PurchaseItem(
                purchase_id=purchase.id,
                variant_id=variants[0].id,
                unit_id=units["Can"].id,
                qty=200,
                factor=1,
                cost_usd=Decimal("0.2500"),
            ),
            PurchaseItem(
                purchase_id=purchase.id,
                variant_id=variants[1].id,
                unit_id=units["Can"].id,
                qty=100,
                factor=1,
                cost_usd=Decimal("0.3000"),
            ),
            PurchaseItem(
                purchase_id=purchase.id,
                variant_id=variants[2].id,
                unit_id=units["Pack"].id,
                qty=100,
                factor=1,
                cost_usd=Decimal("0.2000"),
            ),
        ]

        db.add_all(purchase_items)

        # =====================================
        # 11. STOCK MOVEMENTS
        # =====================================

        stock_movements = [
            StockMovement(
                variant_id=variants[0].id,
                qty_base=200,
                type="purchase",
                ref_table="purchases",
                ref_id=purchase.id,
                note="Initial stock purchase",
                created_by=admin.id,
            ),
            StockMovement(
                variant_id=variants[1].id,
                qty_base=100,
                type="purchase",
                ref_table="purchases",
                ref_id=purchase.id,
                note="Initial stock purchase",
                created_by=admin.id,
            ),
            StockMovement(
                variant_id=variants[2].id,
                qty_base=100,
                type="purchase",
                ref_table="purchases",
                ref_id=purchase.id,
                note="Initial stock purchase",
                created_by=admin.id,
            ),
            StockMovement(
                variant_id=variants[0].id,
                qty_base=50,
                type="adjustment",
                note="Opening demo stock",
                created_by=admin.id,
            ),
            StockMovement(
                variant_id=variants[3].id,
                qty_base=50,
                type="adjustment",
                note="Opening demo stock",
                created_by=admin.id,
            ),
            StockMovement(
                variant_id=variants[4].id,
                qty_base=20,
                type="adjustment",
                note="Opening demo stock",
                created_by=admin.id,
            ),
        ]

        db.add_all(stock_movements)
        db.flush()

        # =====================================
        # 12. SALES
        # =====================================

        customer1 = customers[0]  # Dara
        customer2 = customers[1]  # Sokha

        sale1 = Sale(
            invoice_no="MM-2026-000001",
            cashier_id=cashier.id,
            shift_id=shift.id,
            sale_type="small",
            customer_id=customer1.id,
            subtotal_usd=Decimal("12.00"),
            discount_usd=Decimal("0.00"),
            total_usd=Decimal("12.00"),
            exchange_rate=RATE,
            paid_usd=Decimal("12.00"),
            debt_usd=Decimal("0.00"),
            status="completed",
            created_at=now,
        )

        sale2 = Sale(
            invoice_no="MM-2026-000002",
            cashier_id=cashier.id,
            shift_id=shift.id,
            sale_type="big",
            customer_id=customer2.id,
            subtotal_usd=Decimal("20.00"),
            discount_usd=Decimal("0.00"),
            total_usd=Decimal("20.00"),
            exchange_rate=RATE,
            paid_usd=Decimal("15.00"),
            debt_usd=Decimal("5.00"),
            status="completed",
            created_at=now,
        )

        db.add_all([sale1, sale2])
        db.flush()

        # =====================================
        # 13. SALE ITEMS
        # =====================================

        sale_items = [
            SaleItem(
                sale_id=sale1.id,
                variant_id=variants[0].id,
                unit_id=units["Can"].id,
                qty=10,
                factor=1,
                unit_price_usd=Decimal("0.4000"),
                discount_usd=Decimal("0.00"),
                line_total_usd=Decimal("4.00"),
            ),
            SaleItem(
                sale_id=sale1.id,
                variant_id=variants[2].id,
                unit_id=units["Pack"].id,
                qty=10,
                factor=1,
                unit_price_usd=Decimal("0.3000"),
                discount_usd=Decimal("0.00"),
                line_total_usd=Decimal("3.00"),
            ),
            SaleItem(
                sale_id=sale1.id,
                variant_id=variants[3].id,
                unit_id=units["Pack"].id,
                qty=10,
                factor=1,
                unit_price_usd=Decimal("0.5000"),
                discount_usd=Decimal("0.00"),
                line_total_usd=Decimal("5.00"),
            ),
            SaleItem(
                sale_id=sale2.id,
                variant_id=variants[1].id,
                unit_id=units["Can"].id,
                qty=20,
                factor=1,
                unit_price_usd=Decimal("0.5000"),
                discount_usd=Decimal("0.00"),
                line_total_usd=Decimal("10.00"),
            ),
            SaleItem(
                sale_id=sale2.id,
                variant_id=variants[4].id,
                unit_id=units["Bag"].id,
                qty=1,
                factor=1,
                unit_price_usd=Decimal("10.0000"),
                discount_usd=Decimal("0.00"),
                line_total_usd=Decimal("10.00"),
            ),
        ]

        db.add_all(sale_items)
        db.flush()

        # =====================================
        # 14. PAYMENTS
        # =====================================

        payments = [
            Payment(
                sale_id=sale1.id,
                customer_id=customer1.id,
                currency="USD",
                amount=Decimal("12.00"),
                exchange_rate=RATE,
                amount_usd=Decimal("12.00"),
                method="cash",
                created_by=cashier.id,
            ),
            Payment(
                sale_id=sale2.id,
                customer_id=customer2.id,
                currency="USD",
                amount=Decimal("10.00"),
                exchange_rate=RATE,
                amount_usd=Decimal("10.00"),
                method="aba",
                created_by=cashier.id,
            ),
            Payment(
                sale_id=sale2.id,
                customer_id=customer2.id,
                currency="KHR",
                amount=Decimal("20500.00"),
                exchange_rate=RATE,
                amount_usd=Decimal("5.00"),
                method="cash",
                created_by=cashier.id,
            ),
        ]

        db.add_all(payments)
        db.flush()

        # =====================================
        # 15. CUSTOMER LEDGER
        # =====================================

        ledger_entries = [
            CustomerLedger(
                customer_id=customer2.id,
                type="credit_sale",
                amount_usd=Decimal("10.00"),
                sale_id=sale2.id,
                payment_id=None,
                note="Credit sale MM-2026-000002",
                created_by=cashier.id,
            ),
            CustomerLedger(
                customer_id=customer2.id,
                type="repayment",
                amount_usd=Decimal("-5.00"),
                sale_id=sale2.id,
                payment_id=payments[2].id,
                note="Partial debt repayment",
                created_by=cashier.id,
            ),
        ]

        db.add_all(ledger_entries)

        # =====================================
        # 16. SALE STOCK MOVEMENTS
        # =====================================

        sale_stock_movements = [
            StockMovement(
                variant_id=variants[0].id,
                qty_base=-10,
                type="sale",
                ref_table="sales",
                ref_id=sale1.id,
                note="Sold on invoice MM-2026-000001",
                created_by=cashier.id,
            ),
            StockMovement(
                variant_id=variants[2].id,
                qty_base=-10,
                type="sale",
                ref_table="sales",
                ref_id=sale1.id,
                note="Sold on invoice MM-2026-000001",
                created_by=cashier.id,
            ),
            StockMovement(
                variant_id=variants[3].id,
                qty_base=-10,
                type="sale",
                ref_table="sales",
                ref_id=sale1.id,
                note="Sold on invoice MM-2026-000001",
                created_by=cashier.id,
            ),
            StockMovement(
                variant_id=variants[1].id,
                qty_base=-20,
                type="sale",
                ref_table="sales",
                ref_id=sale2.id,
                note="Sold on invoice MM-2026-000002",
                created_by=cashier.id,
            ),
            StockMovement(
                variant_id=variants[4].id,
                qty_base=-1,
                type="sale",
                ref_table="sales",
                ref_id=sale2.id,
                note="Sold on invoice MM-2026-000002",
                created_by=cashier.id,
            ),
        ]

        db.add_all(sale_stock_movements)
        db.flush()

        # =====================================
        # COMMIT
        # =====================================

        db.commit()

        print("\n====================================")
        print("MIDDLE MART POS SEED SUCCESSFUL")
        print("====================================")
        print("Roles: 3")
        print("Users: 3")
        print("Categories: 12")
        print("Units: 11")
        print("Products: 5")
        print("Product variants: 5")
        print("Customers: 5")
        print("Suppliers: 3")
        print("Purchases: 1")
        print("Sales: 2")
        print("Payments: 3")
        print("Exchange rate: 4100 KHR/USD")
        print("====================================")

    except Exception as e:
        db.rollback()
        print(f"\nSEED FAILED: {e}")
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
