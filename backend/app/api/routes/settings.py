"""
Shop settings: one row with the shop's name, address and receipt options.

Everyone who is logged in can read them (receipts need them); only admins
can change them.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.shop_setting import ShopSetting
from app.schemas.shop_setting import ShopSettingResponse, ShopSettingUpdate


router = APIRouter(prefix="/settings", tags=["Settings"])


def get_shop_settings(db: Session) -> ShopSetting:
    """Return the settings row, creating it with defaults the first time."""
    settings = db.get(ShopSetting, 1)
    if settings is None:
        settings = ShopSetting(id=1)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


@router.get("/", response_model=ShopSettingResponse)
def read_settings(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return get_shop_settings(db)


@router.put("/", response_model=ShopSettingResponse)
def update_settings(
    data: ShopSettingUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("settings.shop")),
):
    settings = get_shop_settings(db)
    for field, value in data.model_dump().items():
        setattr(settings, field, value)
    db.commit()
    db.refresh(settings)
    return settings
