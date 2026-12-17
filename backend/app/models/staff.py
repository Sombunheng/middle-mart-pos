"""
Staff requests, salaries, loans and payslips (see app/api/routes/staff.py).

- Every employee can send a request: a day off, to borrow money, or a problem.
  An admin (permission "staff.manage") approves or rejects it.
- Each employee has a fixed monthly salary in USD.
- Money an employee borrows is a loan, paid back by a fixed cut on each payslip.
- Each month the admin makes one payslip per employee. Absent days are cut at
  salary / work days. A payslip counts (and reduces loans) once it is "paid".
"""

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class EmployeePay(Base):
    """An employee's monthly salary. Kept apart from users so salaries are
    never sent with the normal user data."""

    __tablename__ = "employee_pay"
    __table_args__ = (CheckConstraint("monthly_salary_usd >= 0", name="ck_employee_pay_salary_nonneg"),)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    monthly_salary_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now, server_default=func.now(), nullable=False
    )


REQUEST_TYPES = ("leave", "advance", "problem")
REQUEST_STATUSES = ("pending", "approved", "rejected", "cancelled")


class StaffRequest(Base):
    __tablename__ = "staff_requests"
    __table_args__ = (
        CheckConstraint("type IN ('leave', 'advance', 'problem')", name="ck_staff_requests_type"),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'cancelled')", name="ck_staff_requests_status"
        ),
        CheckConstraint(
            "type != 'leave' OR (start_date IS NOT NULL AND end_date IS NOT NULL AND end_date >= start_date)",
            name="ck_staff_requests_leave_dates",
        ),
        CheckConstraint("type != 'advance' OR amount_usd > 0", name="ck_staff_requests_advance_amount"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    # Short subject and the employee's explanation
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    message: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Day off: first and last day (both included)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Set by the admin when approving a day off: paid days are not cut from salary
    leave_paid: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    # Borrow money: how much, and the monthly cut the employee asks for
    amount_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    installment_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)

    # The admin's answer
    admin_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False, index=True
    )

    user: Mapped["User"] = relationship(foreign_keys=[user_id])
    reviewer: Mapped["User | None"] = relationship(foreign_keys=[reviewed_by])
    loan: Mapped["StaffLoan | None"] = relationship(back_populates="request", uselist=False)


class StaffLoan(Base):
    """Money lent to an employee (salary advance), cut from payslips."""

    __tablename__ = "staff_loans"
    __table_args__ = (
        CheckConstraint("amount_usd > 0", name="ck_staff_loans_amount_pos"),
        CheckConstraint("installment_usd > 0", name="ck_staff_loans_installment_pos"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("staff_requests.id"), nullable=True, unique=True)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # How much to cut on each payslip until it is paid back
    installment_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    loan_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False
    )

    user: Mapped["User"] = relationship(foreign_keys=[user_id])
    request: Mapped["StaffRequest | None"] = relationship(back_populates="loan")
    deductions: Mapped[list["PayslipLoanDeduction"]] = relationship(back_populates="loan")


class Payslip(Base):
    """One employee's pay for one month."""

    __tablename__ = "payslips"
    __table_args__ = (
        UniqueConstraint("user_id", "month", name="uq_payslips_user_month"),
        CheckConstraint("status IN ('draft', 'paid')", name="ck_payslips_status"),
        CheckConstraint("work_days > 0", name="ck_payslips_work_days_pos"),
        CheckConstraint("absent_days >= 0", name="ck_payslips_absent_nonneg"),
        CheckConstraint("net_usd >= 0", name="ck_payslips_net_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    # First day of the month this payslip is for
    month: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")

    base_salary_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # Working days the salary covers; one absent day costs base / work_days
    work_days: Mapped[int] = mapped_column(Integer, nullable=False, default=26)
    absent_days: Mapped[Decimal] = mapped_column(Numeric(5, 1), nullable=False, default=0)
    absence_cut_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    loan_cut_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    bonus_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    other_cut_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    net_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)

    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(foreign_keys=[user_id])
    loan_deductions: Mapped[list["PayslipLoanDeduction"]] = relationship(
        back_populates="payslip", cascade="all, delete-orphan"
    )


class PayslipLoanDeduction(Base):
    """How much of one loan a payslip pays back."""

    __tablename__ = "payslip_loan_deductions"
    __table_args__ = (
        UniqueConstraint("payslip_id", "loan_id", name="uq_payslip_loan"),
        CheckConstraint("amount_usd > 0", name="ck_payslip_loan_amount_pos"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    payslip_id: Mapped[int] = mapped_column(ForeignKey("payslips.id", ondelete="CASCADE"), nullable=False)
    loan_id: Mapped[int] = mapped_column(ForeignKey("staff_loans.id"), nullable=False, index=True)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    payslip: Mapped["Payslip"] = relationship(back_populates="loan_deductions")
    loan: Mapped["StaffLoan"] = relationship(back_populates="deductions")
