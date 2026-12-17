"""
The list of permissions a staff account can have.

Each role has a set of permissions (edited in Settings). A single user can
also be given a custom set that replaces their role's set. The "admin" role
always has every permission and can't be changed, so the shop can never be
locked out.

Staff accounts, roles and permissions themselves are managed by admins only.

Checking in and out (attendance) and the "My Work" page (sending requests,
seeing one's own salary and payslips) need no permission: every active staff
member can do it.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models.user import User

ADMIN_ROLE = "admin"

# (key, label, group). The order here is the order shown in Settings.
PERMISSIONS: list[tuple[str, str, str]] = [
    ("dashboard.view", "See the dashboard", "General"),
    ("pos.use", "Sell in the POS and open/close own shift", "POS"),
    ("pos.edit_price", "Change the selling price in the cart", "POS"),
    ("products.view", "See products, categories, units and price list", "Products"),
    ("products.manage", "Add and edit products, categories, units and prices", "Products"),
    ("products.delete", "Delete products and price groups", "Products"),
    ("inventory.view", "See inventory", "Inventory"),
    ("inventory.adjust", "Adjust stock by hand", "Inventory"),
    ("purchases.view", "See purchases and suppliers", "Purchases"),
    ("purchases.manage", "Receive and undo purchases, edit suppliers", "Purchases"),
    ("customers.view", "See customers", "Customers"),
    ("customers.manage", "Add, edit and turn off customers", "Customers"),
    ("customers.delete", "Delete customers", "Customers"),
    ("customers.online_access", "Give or remove online shop access", "Customers"),
    ("ledger.view", "See the customer ledger", "Customer debt"),
    ("ledger.repayment", "Take debt repayments", "Customer debt"),
    ("ledger.adjust", "Adjust a customer's debt", "Customer debt"),
    ("sales.view", "See sales history", "Sales"),
    ("sales.void", "Void sales", "Sales"),
    ("online_orders.manage", "See and handle online orders", "Sales"),
    ("payments.view", "See payments", "Sales"),
    ("shifts.view", "See the shifts page", "Shifts"),
    ("shifts.manage_all", "See and close other cashiers' shifts", "Shifts"),
    ("attendance.view", "See everyone's attendance", "Attendance"),
    ("attendance.display", "Show the attendance QR code on a shop screen", "Attendance"),
    ("staff.manage", "Answer staff requests, set salaries, loans and payslips", "Staff & payroll"),
    ("reports.view", "See reports", "Reports"),
    ("settings.exchange_rate", "Set the exchange rate", "Settings"),
    ("settings.shop", "Change shop details and receipts", "Settings"),
]

ALL_PERMISSIONS: list[str] = [key for key, _, _ in PERMISSIONS]
_KNOWN = set(ALL_PERMISSIONS)

# Starting permissions, matching how the app behaved before permissions
# could be edited. Roles created later start as a copy of "cashier".
_CASHIER = [
    "dashboard.view",
    "pos.use",
    "products.view",
    "inventory.view",
    "inventory.adjust",
    "purchases.view",
    "purchases.manage",
    "customers.view",
    "customers.manage",
    "ledger.view",
    "ledger.repayment",
    "sales.view",
    "online_orders.manage",
    "payments.view",
    "shifts.view",
]
_MANAGER = _CASHIER + [
    "pos.edit_price",
    "products.manage",
    "customers.delete",
    "customers.online_access",
    "ledger.adjust",
    "sales.void",
    "shifts.manage_all",
    "reports.view",
    "settings.exchange_rate",
    "attendance.view",
    "attendance.display",
]

DEFAULT_ROLE_PERMISSIONS: dict[str, list[str]] = {
    "manager": _MANAGER,
    "cashier": _CASHIER,
}


def clean(keys: list[str] | None) -> list[str]:
    """Known keys only, without repeats, in catalogue order."""
    wanted = set(keys or [])
    return [k for k in ALL_PERMISSIONS if k in wanted]


def unknown(keys: list[str]) -> list[str]:
    return [k for k in keys if k not in _KNOWN]


def default_for_role(role_name: str) -> list[str]:
    name = (role_name or "").strip().lower()
    if name == ADMIN_ROLE:
        return list(ALL_PERMISSIONS)
    return list(DEFAULT_ROLE_PERMISSIONS.get(name, _CASHIER))


def role_permissions(role) -> list[str]:
    if role is None:
        return []
    if role.name.strip().lower() == ADMIN_ROLE:
        return list(ALL_PERMISSIONS)
    if role.permissions is None:
        return default_for_role(role.name)
    return clean(role.permissions)


def is_admin(user: "User") -> bool:
    return bool(user.role and user.role.name.strip().lower() == ADMIN_ROLE)


def user_permissions(user: "User") -> list[str]:
    """What this user may do: everything for admins, else their custom set
    if they have one, else their role's set."""
    if is_admin(user):
        return list(ALL_PERMISSIONS)
    if user.permissions is not None:
        return clean(user.permissions)
    return role_permissions(user.role)


def has_permission(user: "User", key: str) -> bool:
    return key in user_permissions(user)
