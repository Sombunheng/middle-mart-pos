
from sqlalchemy.orm import configure_mappers

# Import all models so SQLAlchemy registers them.
from app.models import (
    User,
    Role,
    Product,
    ProductVariant,
    ProductUnit,
    PriceGroup,
    PriceGroupPrice,
    Category,
    Unit,
    Sale,
    SaleItem,
    Payment,
    Customer,
    CustomerLedger,
    Purchase,
    PurchaseItem,
    Supplier,
    StockMovement,
    Shift,
    ExchangeRate,
)

try:
    configure_mappers()
    print("All SQLAlchemy relationships are configured correctly!")

except Exception as e:
    print("Relationship configuration error:")
    print(e)
    raise
