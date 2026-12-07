from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.models.role import Role
from app.schemas.role import (
    roleCreate,
    roleResponse,
    roleUpdate,
)
from app.api.deps import get_current_user, require_role
from app.core import permissions as perms
from app.schemas.user import PermissionsUpdate

# Permissions are checked by these names, so they can't be renamed or deleted
BUILT_IN_ROLES = {"admin", "manager", "cashier"}


router = APIRouter(
    prefix="/roles",
    tags=["Roles"],
)


# CREATE ROLE
@router.post(
    "/",
    response_model=roleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_role(
    role_data: roleCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("admin")),
):
    role_name = role_data.name.strip()

    if not role_name:
        raise HTTPException(
            status_code=400,
            detail="Role name cannot be empty",
        )

    existing_role = db.query(Role).filter(
        Role.name == role_name
    ).first()

    if existing_role:
        raise HTTPException(
            status_code=409,
            detail="Role already exists",
        )

    # New roles start with the same permissions as a cashier
    role = Role(name=role_name, permissions=perms.default_for_role(role_name))

    try:
        db.add(role)
        db.commit()
        db.refresh(role)
        return role

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Role already exists",
        )


# GET ALL ROLES
@router.get(
    "/",
    response_model=list[roleResponse],
)
def get_roles(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return db.query(Role).order_by(Role.id).all()


# LIST OF ALL PERMISSIONS (for the Settings page)
@router.get("/permissions")
def list_permissions(
    current_user=Depends(require_role("admin")),
):
    return [
        {"key": key, "label": label, "group": group}
        for key, label, group in perms.PERMISSIONS
    ]


# SET A ROLE'S PERMISSIONS
@router.put(
    "/{role_id}/permissions",
    response_model=roleResponse,
)
def set_role_permissions(
    role_id: int,
    data: PermissionsUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("admin")),
):
    role = db.get(Role, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    if role.name.strip().lower() == perms.ADMIN_ROLE:
        raise HTTPException(status_code=400, detail="The admin role always has every permission")

    if data.permissions is None:
        # Back to the starting permissions for this role
        role.permissions = perms.default_for_role(role.name)
    else:
        bad = perms.unknown(data.permissions)
        if bad:
            raise HTTPException(status_code=400, detail=f"Unknown permission: {', '.join(bad)}")
        role.permissions = perms.clean(data.permissions)

    db.commit()
    db.refresh(role)
    return role


# GET ROLE BY ID
@router.get(
    "/{role_id}",
    response_model=roleResponse,
)
def get_role(
    role_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    role = db.query(Role).filter(
        Role.id == role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=404,
            detail="Role not found",
        )

    return role


# UPDATE ROLE
@router.put(
    "/{role_id}",
    response_model=roleResponse,
)
def update_role(
    role_id: int,
    role_data: roleUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("admin")),
):
    role = db.query(Role).filter(
        Role.id == role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=404,
            detail="Role not found",
        )

    if role.name in BUILT_IN_ROLES:
        raise HTTPException(
            status_code=400,
            detail="Built-in roles (admin, manager, cashier) can't be renamed",
        )

    role_name = (role_data.name or "").strip()

    if not role_name:
        raise HTTPException(
            status_code=400,
            detail="Role name cannot be empty",
        )

    existing_role = db.query(Role).filter(
        Role.name == role_name,
        Role.id != role_id,
    ).first()

    if existing_role:
        raise HTTPException(
            status_code=409,
            detail="Role name already exists",
        )

    role.name = role_name

    try:
        db.commit()
        db.refresh(role)
        return role

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Role name already exists",
        )


# DELETE ROLE
@router.delete(
    "/{role_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_role(
    role_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("admin")),
):
    role = db.query(Role).filter(
        Role.id == role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=404,
            detail="Role not found",
        )

    if role.name in BUILT_IN_ROLES:
        raise HTTPException(
            status_code=400,
            detail="Built-in roles (admin, manager, cashier) can't be deleted",
        )

    if role.users:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete a role assigned to users",
        )

    db.delete(role)
    db.commit()

    return None