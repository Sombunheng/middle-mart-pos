import re
from decimal import Decimal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator


# "11.5564, 104.9282" (optionally with spaces / no comma space)
_LAT_LNG = re.compile(r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$")

# Hosts that Google Maps share links use
_MAP_HOSTS = (
    "google.com",
    "google.com.kh",
    "goo.gl",
    "maps.app.goo.gl",
    "maps.google.com",
)


def normalize_map_url(value: str | None) -> str | None:
    """
    Accept a Google Maps link or GPS numbers ("11.5564, 104.9282").
    GPS numbers are turned into a Google Maps link. Empty -> None.
    """
    if value is None:
        return None

    value = value.strip()
    if not value:
        return None

    match = _LAT_LNG.match(value)
    if match:
        lat, lng = float(match.group(1)), float(match.group(2))
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError("GPS numbers are out of range")
        return f"https://www.google.com/maps?q={lat},{lng}"

    url = urlparse(value)
    host = (url.hostname or "").lower()
    if url.scheme not in ("http", "https") or not any(
        host == h or host.endswith("." + h) for h in _MAP_HOSTS
    ):
        raise ValueError(
            "Paste a Google Maps link (https://maps.app.goo.gl/...) "
            "or GPS numbers like 11.5564, 104.9282"
        )

    if len(value) > 500:
        raise ValueError("Map link is too long")

    return value


def _blank_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


# CREATE CUSTOMER
class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    map_url: str | None = None

    credit_limit_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v

    @field_validator("phone", "address", mode="before")
    @classmethod
    def _blank(cls, v):
        return _blank_to_none(v)

    @field_validator("map_url", mode="before")
    @classmethod
    def _map(cls, v):
        return normalize_map_url(v)


# UPDATE CUSTOMER
class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    map_url: str | None = None

    credit_limit_usd: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=12,
        decimal_places=2,
    )

    @field_validator("name")
    @classmethod
    def _name(cls, v: str | None) -> str | None:
        if v is None:
            raise ValueError("Name cannot be empty")
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v

    @field_validator("credit_limit_usd")
    @classmethod
    def _limit(cls, v):
        if v is None:
            raise ValueError("Credit limit cannot be empty")
        return v

    @field_validator("phone", "address", mode="before")
    @classmethod
    def _blank(cls, v):
        return _blank_to_none(v)

    @field_validator("map_url", mode="before")
    @classmethod
    def _map(cls, v):
        return normalize_map_url(v)


# CUSTOMER RESPONSE
class CustomerResponse(BaseModel):
    id: int
    name: str
    phone: str | None
    address: str | None
    map_url: str | None = None
    credit_limit_usd: Decimal
    is_active: bool
    # Can sign in to the online shop (staff set a password)
    has_online_account: bool = False

    model_config = ConfigDict(from_attributes=True)


class CustomerPage(BaseModel):
    """One page of the customer list, plus counts for the summary cards."""
    items: list[CustomerResponse]
    total: int  # rows matching the current search / filter
    page: int
    page_size: int
    total_all: int  # whole customer list
    total_active: int
    total_inactive: int
    total_with_map: int
