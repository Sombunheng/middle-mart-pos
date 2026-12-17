import re
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ShopSettingUpdate(BaseModel):
    name_en: str = Field(min_length=1, max_length=150)
    name_km: str = Field(min_length=1, max_length=150)
    address: str = Field(default="", max_length=300)
    phone: str = Field(default="", max_length=100)
    receipt_footer: str | None = Field(default=None, max_length=500)
    big_invoice_min_usd: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    telegram_url: str | None = Field(default=None, max_length=300)

    @field_validator("name_en", "name_km", "address", "phone")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("receipt_footer")
    @classmethod
    def empty_footer_is_none(cls, value: str | None) -> str | None:
        value = (value or "").strip()
        return value or None

    @field_validator("telegram_url")
    @classmethod
    def telegram_link(cls, value: str | None) -> str | None:
        """Accept @username, t.me/username or a full https link."""
        value = (value or "").strip()
        if not value:
            return None
        if value.startswith("@"):
            value = value[1:]
        if re.fullmatch(r"[A-Za-z0-9_]{4,32}", value):
            return f"https://t.me/{value}"
        if re.fullmatch(r"(https?://)?(t\.me|telegram\.me)/[A-Za-z0-9_+/-]+", value):
            return value if value.startswith("http") else f"https://{value}"
        raise ValueError("Enter a Telegram @username or a t.me link")


class StockSettingUpdate(BaseModel):
    allow_negative_stock: bool


class ShopSettingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name_en: str
    name_km: str
    address: str
    phone: str
    receipt_footer: str | None
    big_invoice_min_usd: Decimal
    telegram_url: str | None = None
    allow_negative_stock: bool = False
    updated_at: datetime
