from sqlalchemy.orm import Session

from app.models.price_group import PriceGroup
from app.models.product import Product


def main_price_group(db: Session, product: Product) -> PriceGroup:
    """The price group edited by the product form and the Product Units page
    (created if missing): the group used by the most flavors."""
    groups = sorted(product.price_groups, key=lambda g: g.id)
    if groups:
        return max(groups, key=lambda g: sum(1 for v in product.variants if v.price_group_id == g.id))
    group = PriceGroup(product_id=product.id, name="Standard")
    db.add(group)
    db.flush()
    db.refresh(product)
    return group
