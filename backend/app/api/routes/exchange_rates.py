from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.exchange_rate import ExchangeRate
from app.schemas.exchange_rate import (
    ExchangeRateCreate,
    ExchangeRateResponse,
)
from app.api.deps import get_current_user, require_permission


router = APIRouter(
    prefix="/exchange-rates",
    tags=["Exchange Rates"],
)


# CREATE EXCHANGE RATE
@router.post(
    "/",
    response_model=ExchangeRateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_exchange_rate(
    rate_data: ExchangeRateCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("settings.exchange_rate")),
):
    new_rate = ExchangeRate(
        usd_buy_rate=rate_data.usd_buy_rate,
        usd_sell_rate=rate_data.usd_sell_rate,
        created_by=current_user.id,
    )

    try:
        db.add(new_rate)
        db.commit()
        db.refresh(new_rate)

        return new_rate

    except Exception as e:
        db.rollback()
        print(f"Exchange rate creation error: {e}")

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create exchange rate",
        )

# GET ALL EXCHANGE RATES
@router.get(
    "/",
    response_model=list[ExchangeRateResponse],
)
def get_exchange_rates(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rates = (
        db.query(ExchangeRate)
        .order_by(
            ExchangeRate.effective_at.desc(),
            ExchangeRate.id.desc(),
        )
        .all()
    )

    return rates


# GET LATEST EXCHANGE RATE
@router.get(
    "/latest",
    response_model=ExchangeRateResponse,
)
def get_latest_exchange_rate(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rate = (
        db.query(ExchangeRate)
        .order_by(
            ExchangeRate.effective_at.desc(),
            ExchangeRate.id.desc(),
        )
        .first()
    )

    if not rate:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No exchange rate found",
        )

    return rate


# GET EXCHANGE RATE BY ID
@router.get(
    "/{rate_id}",
    response_model=ExchangeRateResponse,
)
def get_exchange_rate(
    rate_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rate = (
        db.query(ExchangeRate)
        .filter(ExchangeRate.id == rate_id)
        .first()
    )

    if not rate:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exchange rate not found",
        )

    return rate