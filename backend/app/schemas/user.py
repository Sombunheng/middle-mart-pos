from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    # Plain password; it is hashed before saving
    password: str = Field(min_length=4, max_length=100)
    full_name: str = Field(min_length=1, max_length=100)
    role_id: int = Field(gt=0)


class UserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=50)
    full_name: str | None = Field(default=None, min_length=1, max_length=100)
    role_id: int | None = Field(default=None, gt=0)
    is_active: bool | None = None


class PasswordReset(BaseModel):
    password: str = Field(min_length=4, max_length=100)


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str
    role_id: int
    role_name: str | None = None
    is_active: bool
    created_at: datetime
    # True when this user has their own permission set instead of the role's
    custom_permissions: bool = False
    # What the user may actually do (role's set, or their custom set)
    effective_permissions: list[str] = []

    model_config = ConfigDict(from_attributes=True)


class PermissionsUpdate(BaseModel):
    # None = go back to the role's permissions (users only)
    permissions: list[str] | None = None
