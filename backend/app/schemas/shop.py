import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def normalize_phone(value: str) -> str:
    """Cambodian phone number as local digits: '+855 12 345 678' -> '012345678'."""
    digits = re.sub(r"\D", "", value or "")
    if digits.startswith("855"):
        digits = "0" + digits[3:]
    elif digits and not digits.startswith("0"):
        digits = "0" + digits
    if not 9 <= len(digits) <= 10:
        raise ValueError("Enter a valid phone number, e.g. 012 345 678")
    return digits


class _Phone(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def _phone(cls, value: str) -> str:
        return normalize_phone(value)


class CustomerLogin(_Phone):
    password: str = Field(min_length=1, max_length=128)


class OnlinePasswordSet(BaseModel):
    """Staff giving a customer an online shop password (new or reset)."""
    password: str = Field(min_length=6, max_length=128)


class CustomerPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class OrderItemIn(BaseModel):
    variant_id: int = Field(gt=0)
    product_unit_id: int = Field(gt=0)
    qty: int = Field(gt=0, le=999)


class OrderCreate(BaseModel):
    fulfillment: Literal["delivery", "pickup"]
    contact_name: str = Field(min_length=1, max_length=150)
    phone: str
    address: str | None = Field(default=None, max_length=500)
    map_url: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=500)
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)

    @field_validator("phone")
    @classmethod
    def _phone(cls, value: str) -> str:
        return normalize_phone(value)

    @field_validator("contact_name", "address", "map_url", "note")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None

    @field_validator("map_url")
    @classmethod
    def _map_url(cls, value: str | None) -> str | None:
        if value and not re.match(r"^https?://", value):
            raise ValueError("The map link must start with http:// or https://")
        return value

    @model_validator(mode="after")
    def _check(self):
        if not self.contact_name:
            raise ValueError("Enter your name")
        if self.fulfillment == "delivery" and not self.address:
            raise ValueError("Enter the delivery address")
        return self


class OrderStatusChange(BaseModel):
    status: Literal["confirmed", "ready", "cancelled"]
    reason: str | None = Field(default=None, max_length=500)
