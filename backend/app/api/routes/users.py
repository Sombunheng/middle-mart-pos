from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_role
from app.core.database import get_db
from app.core.security import hash_password
from app.models.role import Role
from app.models.sale import Sale
from app.models.shift import Shift
from app.models.user import User
from app.core import permissions as perms
from app.schemas.user import PasswordReset, PermissionsUpdate, UserCreate, UserResponse, UserUpdate

router = APIRouter(
    prefix="/users",
    tags=["Users"],
)

admin_only = require_role("admin")


def _active_admins(db: Session, exclude_id: int | None = None) -> int:
    query = db.query(func.count(User.id)).join(Role).filter(Role.name == "admin", User.is_active.is_(True))
    if exclude_id is not None:
        query = query.filter(User.id != exclude_id)
    return query.scalar()


def _check_username(db: Session, username: str, user_id: int | None = None) -> str:
    username = username.strip()
    if len(username) < 3 or " " in username:
        raise HTTPException(status_code=400, detail="Username needs 3+ characters and no spaces")
    query = db.query(User.id).filter(func.lower(User.username) == username.lower())
    if user_id is not None:
        query = query.filter(User.id != user_id)
    if query.first():
        raise HTTPException(status_code=409, detail=f'Username "{username}" is already taken')
    return username


def _get_role(db: Session, role_id: int) -> Role:
    role = db.get(Role, role_id)
    if not role:
        raise HTTPException(status_code=400, detail="Role not found")
    return role


# CREATE USER
@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(user_data: UserCreate, db: Session = Depends(get_db), current_user=Depends(admin_only)):
    role = _get_role(db, user_data.role_id)
    new_user = User(
        username=_check_username(db, user_data.username),
        password_hash=hash_password(user_data.password),
        full_name=user_data.full_name.strip(),
        role_id=role.id,
        is_active=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


# LIST USERS (Users page): with sales count and open shift
@router.get("/with-stats")
def users_with_stats(db: Session = Depends(get_db), current_user=Depends(admin_only)):
    users = db.query(User).options(selectinload(User.role)).order_by(User.is_active.desc(), User.id).all()
    sales = dict(
        db.query(Sale.cashier_id, func.count(Sale.id)).filter(Sale.status == "completed").group_by(Sale.cashier_id).all()
    )
    last_sale = dict(db.query(Sale.cashier_id, func.max(Sale.created_at)).group_by(Sale.cashier_id).all())
    open_shift = dict(db.query(Shift.cashier_id, Shift.id).filter(Shift.closed_at.is_(None)).all())
    return [
        {
            **UserResponse.model_validate(u).model_dump(),
            "sales_count": int(sales.get(u.id, 0)),
            "last_sale_at": last_sale.get(u.id),
            "open_shift_id": open_shift.get(u.id),
            "is_me": u.id == current_user.id,
        }
        for u in users
    ]


@router.get("/", response_model=list[UserResponse])
def get_users(db: Session = Depends(get_db), current_user=Depends(admin_only)):
    return db.query(User).order_by(User.id).all()


# UPDATE USER (name, username, role, on/off)
@router.put("/{user_id}", response_model=UserResponse)
def update_user(user_id: int, data: UserUpdate, db: Session = Depends(get_db), current_user=Depends(admin_only)):
    user = db.query(User).filter(User.id == user_id).with_for_update().first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if data.username is not None:
        user.username = _check_username(db, data.username, user.id)
    if data.full_name is not None:
        user.full_name = data.full_name.strip()

    new_role = _get_role(db, data.role_id) if data.role_id is not None else user.role
    turning_off = data.is_active is False and user.is_active
    losing_admin = user.role.name == "admin" and (new_role.name != "admin" or turning_off)

    if user.id == current_user.id and (turning_off or new_role.name != "admin"):
        raise HTTPException(status_code=400, detail="You can't turn off or demote your own account")
    if losing_admin and user.is_active and _active_admins(db, exclude_id=user.id) == 0:
        raise HTTPException(status_code=400, detail="There must be at least one active admin")

    user.role_id = new_role.id
    if data.is_active is not None:
        user.is_active = data.is_active

    db.commit()
    db.refresh(user)
    return user


# RESET PASSWORD
@router.post("/{user_id}/password", status_code=status.HTTP_204_NO_CONTENT)
def reset_password(user_id: int, data: PasswordReset, db: Session = Depends(get_db), current_user=Depends(admin_only)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.password_hash = hash_password(data.password)
    db.commit()


# SET A USER'S OWN PERMISSIONS (None = same as their role)
@router.put("/{user_id}/permissions", response_model=UserResponse)
def set_user_permissions(
    user_id: int, data: PermissionsUpdate, db: Session = Depends(get_db), current_user=Depends(admin_only)
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if data.permissions is None:
        user.permissions = None
    else:
        if perms.is_admin(user):
            raise HTTPException(status_code=400, detail="Admins always have every permission")
        bad = perms.unknown(data.permissions)
        if bad:
            raise HTTPException(status_code=400, detail=f"Unknown permission: {', '.join(bad)}")
        user.permissions = perms.clean(data.permissions)

    db.commit()
    db.refresh(user)
    return user
