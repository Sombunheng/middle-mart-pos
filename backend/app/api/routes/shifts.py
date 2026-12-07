from datetime import datetime, timezone

from datetime import date, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.api.deps import get_current_user, require_permission
from app.core.permissions import has_permission
from app.services.shift_service import shift_summary

from app.models.shift import Shift
from app.schemas.shift import (
    ShiftOpen,
    ShiftClose,
    ShiftResponse,
)


router = APIRouter(
    prefix="/shifts",
    tags=["Shifts"],
)


# OPEN SHIFT
@router.post(
    "/open",
    response_model=ShiftResponse,
    status_code=status.HTTP_201_CREATED,
)
def open_shift(
    shift_data: ShiftOpen,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("pos.use")),
):
    # Check whether this cashier already has an open shift
    existing_shift = db.query(Shift).filter(
        Shift.cashier_id == current_user.id,
        Shift.closed_at.is_(None),
    ).first()

    if existing_shift:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an open shift",
        )

    shift = Shift(
        cashier_id=current_user.id,
        opening_cash_usd=shift_data.opening_cash_usd,
        opening_cash_khr=shift_data.opening_cash_khr,
    )

    try:
        db.add(shift)
        db.commit()
        db.refresh(shift)
        return shift

    except Exception:
        db.rollback()
        raise


# GET CURRENT OPEN SHIFT
@router.get(
    "/current",
    response_model=ShiftResponse,
)
def get_current_shift(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    shift = db.query(Shift).filter(
        Shift.cashier_id == current_user.id,
        Shift.closed_at.is_(None),
    ).first()

    if not shift:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="You do not have an open shift",
        )

    return shift


# CLOSE SHIFT
@router.post(
    "/{shift_id}/close",
    response_model=ShiftResponse,
)
def close_shift(
    shift_id: int,
    shift_data: ShiftClose,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("pos.use")),
):
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
    ).with_for_update().first()

    # Cashiers close their own shift; admin / manager can close anyone's
    if not shift or (shift.cashier_id != current_user.id and not _is_manager(current_user)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shift not found",
        )

    if shift.closed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This shift is already closed",
        )

    shift.closing_cash_usd = shift_data.closing_cash_usd
    shift.closing_cash_khr = shift_data.closing_cash_khr
    shift.closed_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(shift)
        return shift

    except Exception:
        db.rollback()
        raise


# GET CASHIER SHIFT HISTORY
@router.get(
    "/",
    response_model=list[ShiftResponse],
)
def get_shifts(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return db.query(Shift).filter(
        Shift.cashier_id == current_user.id
    ).order_by(
        Shift.opened_at.desc()
    ).all()


def _is_manager(user) -> bool:
    return has_permission(user, "shifts.manage_all")


# SHIFT HISTORY with cash summary (Shifts page).
# Admin / manager see everyone's shifts; cashiers see their own.
@router.get("/history")
def shift_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    cashier_id: int | None = Query(None, gt=0),
    open_only: bool = False,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = db.query(Shift).options(selectinload(Shift.cashier))
    if not _is_manager(current_user):
        query = query.filter(Shift.cashier_id == current_user.id)
    elif cashier_id:
        query = query.filter(Shift.cashier_id == cashier_id)
    if open_only:
        query = query.filter(Shift.closed_at.is_(None))
    if date_from:
        query = query.filter(Shift.opened_at >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Shift.opened_at < datetime.combine(date_to + timedelta(days=1), time.min))

    total = query.count()
    open_count = query.filter(Shift.closed_at.is_(None)).order_by(None).count()
    shifts = (
        query.order_by(Shift.opened_at.desc(), Shift.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "total": total,
        "open_count": open_count,
        "page": page,
        "page_size": page_size,
        "can_see_all": _is_manager(current_user),
        "items": [shift_summary(db, s) for s in shifts],
    }


# ONE SHIFT'S CASH SUMMARY (also used before closing)
@router.get("/{shift_id}/summary")
def get_shift_summary(
    shift_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    shift = db.get(Shift, shift_id)
    if not shift or (shift.cashier_id != current_user.id and not _is_manager(current_user)):
        raise HTTPException(status_code=404, detail="Shift not found")
    return shift_summary(db, shift)


# GET SHIFT BY ID
@router.get(
    "/{shift_id}",
    response_model=ShiftResponse,
)
def get_shift(
    shift_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.cashier_id == current_user.id,
    ).first()

    if not shift:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shift not found",
        )

    return shift