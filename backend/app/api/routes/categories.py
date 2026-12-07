from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.category import Category
from app.models.product import Product
from app.schemas.category import categoryCreate, categoryResponse, categoryUpdate, categoryWithCounts

router = APIRouter(
    prefix="/categories",
    tags=["Categories"],
)

DUPLICATE_NAME = "A category with this English name already exists"


def _name_taken(db: Session, name_en: str, exclude_id: int | None = None) -> bool:
    query = db.query(Category).filter(func.lower(Category.name_en) == name_en.strip().lower())
    if exclude_id is not None:
        query = query.filter(Category.id != exclude_id)
    return db.query(query.exists()).scalar()


@router.post("/", response_model=categoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    category_data: categoryCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    if _name_taken(db, category_data.name_en):
        raise HTTPException(status_code=400, detail=DUPLICATE_NAME)

    new_category = Category(
        name_en=category_data.name_en.strip(),
        name_km=category_data.name_km.strip(),
    )
    db.add(new_category)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=DUPLICATE_NAME)
    db.refresh(new_category)

    return new_category


@router.get("/", response_model=list[categoryResponse])
def get_categories(db: Session = Depends(get_db)):
    return db.query(Category).all()


# Categories with how many products use each one (for the Categories page)
@router.get("/with-counts", response_model=list[categoryWithCounts])
def get_categories_with_counts(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rows = (
        db.query(
            Category,
            func.count(Product.id),
            func.coalesce(func.sum(case((Product.is_active.is_(True), 1), else_=0)), 0),
        )
        .outerjoin(Product, Product.category_id == Category.id)
        .group_by(Category.id)
        .order_by(Category.name_en)
        .all()
    )
    return [
        {
            "id": c.id,
            "name_en": c.name_en,
            "name_km": c.name_km,
            "product_count": int(total),
            "active_product_count": int(active),
        }
        for c, total, active in rows
    ]


@router.get("/{category_id}", response_model=categoryResponse)
def get_category(category_id: int, db: Session = Depends(get_db)):
    category = db.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


@router.put("/{category_id}", response_model=categoryResponse)
def update_category(
    category_id: int,
    data: categoryUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    category = db.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    update_data = data.model_dump(exclude_unset=True)
    if "name_en" in update_data and _name_taken(db, update_data["name_en"], exclude_id=category_id):
        raise HTTPException(status_code=400, detail=DUPLICATE_NAME)

    for field, value in update_data.items():
        if value is not None:
            setattr(category, field, value.strip())

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=DUPLICATE_NAME)
    db.refresh(category)

    return category


@router.delete("/{category_id}")
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("products.manage")),
):
    category = db.get(Category, category_id)
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")

    used_by = db.query(func.count(Product.id)).filter(Product.category_id == category_id).scalar()
    if used_by:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete this category because {used_by} product(s) use it. Move them to another category first.",
        )

    db.delete(category)
    db.commit()

    return {"message": "Category deleted successfully"}
