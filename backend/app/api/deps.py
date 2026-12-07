import jwt

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.models.customer import Customer
from app.core.config import SECRET_KEY, ALGORITHM


oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/auth/login"
)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )

        user_id = payload.get("sub")

        # Online shop customers have their own tokens; never accept one here.
        if user_id is None or payload.get("typ") == "customer":
            raise credentials_exception

        user_id = int(user_id)

    except (jwt.InvalidTokenError, TypeError, ValueError):
        raise credentials_exception

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None or not user.is_active:
        raise credentials_exception

    return user

def require_permission(key: str):
    """Allow the request only if the logged-in user has this permission
    (see app/core/permissions.py). Admins have every permission."""
    from app.core.permissions import has_permission

    def permission_checker(
        current_user: User = Depends(get_current_user),
    ):
        if not has_permission(current_user, key):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have permission to perform this action",
            )

        return current_user

    return permission_checker


def require_role(*allowed_roles: str):

    def role_checker(
        current_user: User = Depends(get_current_user),
    ):
        if current_user.role.name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have permission to perform this action",
            )

        return current_user

    return role_checker


customer_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/shop/auth/login")


def get_current_customer(
    token: str = Depends(customer_oauth2_scheme),
    db: Session = Depends(get_db),
) -> Customer:
    """The online shop customer who sent the request (customer tokens only)."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Please sign in again",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("typ") != "customer":
            raise credentials_exception
        customer_id = int(payload["sub"])
        issued_at = int(payload["iat"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise credentials_exception

    customer = db.get(Customer, customer_id)
    if customer is None or not customer.is_active or not customer.password_hash:
        raise credentials_exception
    # Password was reset (or access removed and given again) after this sign-in
    if customer.registered_at and issued_at < int(customer.registered_at.timestamp()):
        raise credentials_exception
    return customer
