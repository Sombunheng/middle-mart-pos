from fastapi import APIRouter, Depends, HTTPException, status
from app.api.deps import require_permission
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.unit import Unit
from app.schemas.unit import unitCreate , unitResponse , unitUpdate
from app.models import Product , ProductUnit

router = APIRouter(
    prefix="/units",
    tags=["Units"],
)

@router.post("/" , response_model= unitResponse , status_code= status.HTTP_201_CREATED, dependencies=[Depends(require_permission("products.manage"))])
def create_category(
    unit_data : unitCreate ,  db: Session = Depends(get_db)
    ):

    new_unit = Unit(**unit_data.model_dump())
    db.add(new_unit)
    db.commit()
    db.refresh(new_unit)

    return(new_unit)

@router.get("/" , response_model= list[unitResponse] )
def get_categories(db: Session = Depends(get_db)):
    return db.query(Unit).order_by(Unit.id).all()


@router.get("/{unit_id}", response_model=unitResponse)
def get_unit(
    unit_id: int,
    db: Session = Depends(get_db),
):
    unit = db.get(Unit, unit_id)

    if not unit:
        raise HTTPException(404, "Unit not found")

    return unit


@router.put("/{unit_id}", response_model=unitResponse, dependencies=[Depends(require_permission("products.manage"))])
def update_unit(
    unit_id: int,
    data: unitUpdate,
    db: Session = Depends(get_db),
):
    unit = db.get(Unit, unit_id)

    if not unit:
        raise HTTPException(404, "Unit not found")

    update_data = data.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        setattr(unit, field, value)

    db.commit()
    db.refresh(unit)

    return unit


# DELETE UNIT
@router.delete("/{unit_id}", dependencies=[Depends(require_permission("products.manage"))])
def delete_unit(
    unit_id: int,
    db: Session = Depends(get_db),
):
    unit = db.get(Unit, unit_id)

    if not unit:
        raise HTTPException(404, "Unit not found")

    # Prevent deleting units used by products.
    if db.query(ProductUnit).filter(
        ProductUnit.unit_id == unit_id
    ).first():
        raise HTTPException(
            status_code=400,
            detail="Cannot delete unit because products use it",
        )


    if db.query(Product).filter(
        Product.base_unit_id == unit_id
    ).first():
        raise HTTPException(
            status_code=400,
            detail="Cannot delete unit because it is a product's base unit",
        )

    db.delete(unit)
    db.commit()

    return {"message": "Unit deleted successfully"}

