from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash

from app.core.config import (
    SECRET_KEY,
    ALGORITHM,
    ACCESS_TOKEN_EXPIRE_MINUTES,
)


password_hash = PasswordHash.recommended()


# Hash password before saving to database
def hash_password(password: str) -> str:
    return password_hash.hash(password)


# Verify password during login
def verify_password(
    plain_password: str,
    hashed_password: str,
) -> bool:
    return password_hash.verify(
        plain_password,
        hashed_password,
    )


# Generate JWT access token
def create_access_token(data: dict) -> str:
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    token = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM,
    )

    return token

# Online shop customers stay signed in longer than staff.
CUSTOMER_TOKEN_EXPIRE_DAYS = 30


def create_customer_token(customer_id: int) -> str:
    """Token for an online shop customer.

    "typ": "customer" keeps it apart from staff tokens: staff endpoints
    reject it, and customer endpoints accept nothing else.
    """
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=CUSTOMER_TOKEN_EXPIRE_DAYS)
    return jwt.encode(
        {"sub": str(customer_id), "typ": "customer", "iat": int(now.timestamp()), "exp": expire},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
