"""
Staff requests and payroll.

Every employee ("My Work" page):
  - sends a request: a day off, to borrow money, or a problem; the admin gets
    a badge in the app and a Telegram message
  - sees their requests and the admin's answers, their salary, payslips and
    how much they still owe

Admins (permission "staff.manage", "Staff & Payroll" page):
  - approve or reject requests. Approving a day off says whether it is paid;
    approving a loan sets the monthly cut and records the loan
  - set monthly salaries and record loans given in person
  - make one payslip per employee per month. The app suggests absent days
    (unpaid days off + days with no check-in) and loan cuts; the admin can
    change anything until the payslip is marked paid.
"""

import calendar
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.attendance import Attendance
from app.models.staff import EmployeePay, Payslip, PayslipLoanDeduction, StaffLoan, StaffRequest
from app.models.user import User
from app.services import telegram_service

router = APIRouter(prefix="/staff", tags=["Staff & payroll"])

CENT = Decimal("0.01")
ZERO = Decimal("0")
DEFAULT_WORK_DAYS = 26
MAX_LEAVE_DAYS = 60
Money = Field(ZERO, ge=0, le=1_000_000, max_digits=12, decimal_places=2)
TYPE_LABELS = {"leave": "Day off", "advance": "Borrow money", "problem": "Problem"}

manage = require_permission("staff.manage")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def money(value) -> Decimal:
    return Decimal(value or 0).quantize(CENT, rounding=ROUND_HALF_UP)


def _s(value) -> str:
    return str(money(value))


def _clean(text: str | None) -> str | None:
    text = (text or "").strip()
    return text or None


# ---------------- Shared helpers ----------------

def _salary(db: Session, user_id: int) -> Decimal:
    pay = db.get(EmployeePay, user_id)
    return money(pay.monthly_salary_usd) if pay else ZERO


def _paid_back(db: Session, loan_ids: list[int], exclude_payslip: int | None = None) -> dict[int, Decimal]:
    """How much of each loan has been cut on PAID payslips."""
    if not loan_ids:
        return {}
    query = (
        db.query(PayslipLoanDeduction.loan_id, func.coalesce(func.sum(PayslipLoanDeduction.amount_usd), 0))
        .join(Payslip, Payslip.id == PayslipLoanDeduction.payslip_id)
        .filter(PayslipLoanDeduction.loan_id.in_(loan_ids), Payslip.status == "paid")
    )
    if exclude_payslip is not None:
        query = query.filter(Payslip.id != exclude_payslip)
    return {lid: money(total) for lid, total in query.group_by(PayslipLoanDeduction.loan_id).all()}


def _loans(db: Session, user_id: int | None = None) -> list[dict]:
    query = db.query(StaffLoan).options(selectinload(StaffLoan.user))
    if user_id is not None:
        query = query.filter(StaffLoan.user_id == user_id)
    loans = query.order_by(StaffLoan.loan_date.desc(), StaffLoan.id.desc()).all()
    paid = _paid_back(db, [l.id for l in loans])
    rows = []
    for loan in loans:
        back = paid.get(loan.id, ZERO)
        rows.append({
            "id": loan.id,
            "user_id": loan.user_id,
            "full_name": loan.user.full_name if loan.user else None,
            "request_id": loan.request_id,
            "amount_usd": _s(loan.amount_usd),
            "installment_usd": _s(loan.installment_usd),
            "paid_usd": _s(back),
            "remaining_usd": _s(max(ZERO, money(loan.amount_usd) - back)),
            "note": loan.note,
            "loan_date": loan.loan_date,
            "created_at": loan.created_at,
        })
    return rows


def _request_row(r: StaffRequest) -> dict:
    days = (r.end_date - r.start_date).days + 1 if r.start_date and r.end_date else None
    return {
        "id": r.id,
        "user_id": r.user_id,
        "full_name": r.user.full_name if r.user else None,
        "type": r.type,
        "status": r.status,
        "title": r.title,
        "message": r.message,
        "start_date": r.start_date,
        "end_date": r.end_date,
        "days": days,
        "leave_paid": r.leave_paid,
        "amount_usd": _s(r.amount_usd) if r.amount_usd is not None else None,
        "installment_usd": _s(r.installment_usd) if r.installment_usd is not None else None,
        "admin_note": r.admin_note,
        "reviewed_by_name": r.reviewer.full_name if r.reviewer else None,
        "reviewed_at": r.reviewed_at,
        "created_at": r.created_at,
    }


def _payslip_row(p: Payslip) -> dict:
    return {
        "id": p.id,
        "user_id": p.user_id,
        "full_name": p.user.full_name if p.user else None,
        "month": p.month,
        "status": p.status,
        "base_salary_usd": _s(p.base_salary_usd),
        "work_days": p.work_days,
        "absent_days": str(p.absent_days),
        "absence_cut_usd": _s(p.absence_cut_usd),
        "loan_cut_usd": _s(p.loan_cut_usd),
        "bonus_usd": _s(p.bonus_usd),
        "other_cut_usd": _s(p.other_cut_usd),
        "net_usd": _s(p.net_usd),
        "note": p.note,
        "loan_cuts": [{"loan_id": d.loan_id, "amount_usd": _s(d.amount_usd)} for d in p.loan_deductions],
        "created_at": p.created_at,
        "paid_at": p.paid_at,
    }


def _month_start(text: str) -> date:
    try:
        year, month = (int(x) for x in text.split("-")[:2])
        return date(year, month, 1)
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="Month must look like 2026-12")


def _month_end(start: date) -> date:
    return start.replace(day=calendar.monthrange(start.year, start.month)[1])


def _days(start: date, end: date) -> list[date]:
    return [start + timedelta(days=i) for i in range((end - start).days + 1)]


# ---------------- Every employee ----------------

class RequestIn(BaseModel):
    type: Literal["leave", "advance", "problem"]
    title: str = Field(min_length=1, max_length=150)
    message: str | None = Field(None, max_length=2000)
    start_date: date | None = None
    end_date: date | None = None
    amount_usd: Decimal | None = Field(None, gt=0, le=1_000_000, max_digits=12, decimal_places=2)
    installment_usd: Decimal | None = Field(None, gt=0, le=1_000_000, max_digits=12, decimal_places=2)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Write a short subject")
        return v


@router.get("/me")
def my_work(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    requests = (
        db.query(StaffRequest)
        .options(selectinload(StaffRequest.user), selectinload(StaffRequest.reviewer))
        .filter(StaffRequest.user_id == current_user.id)
        .order_by(StaffRequest.created_at.desc())
        .limit(50)
        .all()
    )
    payslips = (
        db.query(Payslip)
        .options(selectinload(Payslip.user), selectinload(Payslip.loan_deductions))
        .filter(Payslip.user_id == current_user.id, Payslip.status == "paid")
        .order_by(Payslip.month.desc())
        .limit(24)
        .all()
    )
    loans = _loans(db, current_user.id)
    return {
        "monthly_salary_usd": _s(_salary(db, current_user.id)),
        "owed_usd": _s(sum((Decimal(l["remaining_usd"]) for l in loans), ZERO)),
        "requests": [_request_row(r) for r in requests],
        "loans": loans,
        "payslips": [_payslip_row(p) for p in payslips],
    }


@router.post("/requests", status_code=201)
def send_request(data: RequestIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    req = StaffRequest(
        user_id=current_user.id,
        type=data.type,
        status="pending",
        title=data.title,
        message=_clean(data.message),
    )
    if data.type == "leave":
        if not data.start_date or not data.end_date:
            raise HTTPException(status_code=422, detail="Pick the first and last day off")
        if data.end_date < data.start_date:
            raise HTTPException(status_code=422, detail="The last day can't be before the first day")
        if (data.end_date - data.start_date).days + 1 > MAX_LEAVE_DAYS:
            raise HTTPException(status_code=422, detail=f"Ask for at most {MAX_LEAVE_DAYS} days at a time")
        if data.start_date < date.today() - timedelta(days=31):
            raise HTTPException(status_code=422, detail="The day off is too far in the past")
        overlap = (
            db.query(StaffRequest)
            .filter(
                StaffRequest.user_id == current_user.id,
                StaffRequest.type == "leave",
                StaffRequest.status.in_(("pending", "approved")),
                StaffRequest.start_date <= data.end_date,
                StaffRequest.end_date >= data.start_date,
            )
            .first()
        )
        if overlap:
            raise HTTPException(status_code=409, detail="You already asked for a day off on some of these days")
        req.start_date, req.end_date = data.start_date, data.end_date
    elif data.type == "advance":
        if not data.amount_usd:
            raise HTTPException(status_code=422, detail="Enter how much money you want to borrow")
        if data.installment_usd and data.installment_usd > data.amount_usd:
            raise HTTPException(status_code=422, detail="The monthly cut can't be more than the amount")
        req.amount_usd = money(data.amount_usd)
        req.installment_usd = money(data.installment_usd) if data.installment_usd else None

    db.add(req)
    db.commit()
    db.refresh(req)

    detail = ""
    if req.type == "leave":
        days = (req.end_date - req.start_date).days + 1
        detail = f"\n📅 {req.start_date:%d %b %Y} → {req.end_date:%d %b %Y} ({days} day{'s' if days > 1 else ''})"
    elif req.type == "advance":
        detail = f"\n💵 ${req.amount_usd}"
        if req.installment_usd:
            detail += f" (cut ${req.installment_usd}/month)"
    telegram_service.notify(
        f"🔔 New staff request: {TYPE_LABELS[req.type]}\n"
        f"👤 {current_user.full_name}\n"
        f"📝 {req.title}{detail}"
        + (f"\n\n{req.message}" if req.message else "")
        + "\n\nOpen Staff & Payroll in the POS to answer."
    )
    return _request_row(req)


@router.post("/requests/{request_id}/cancel")
def cancel_request(request_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    req = db.query(StaffRequest).filter(StaffRequest.id == request_id).with_for_update().first()
    if not req or req.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status != "pending":
        raise HTTPException(status_code=409, detail="Only a request still waiting for an answer can be cancelled")
    req.status = "cancelled"
    db.commit()
    db.refresh(req)
    return _request_row(req)


# ---------------- Admin: requests ----------------

class ApproveIn(BaseModel):
    admin_note: str | None = Field(None, max_length=2000)
    # Day off: is it paid? (unpaid days are cut from salary)
    leave_paid: bool | None = None
    # Borrow money: the amount given and the cut on each payslip
    amount_usd: Decimal | None = Field(None, gt=0, le=1_000_000, max_digits=12, decimal_places=2)
    installment_usd: Decimal | None = Field(None, gt=0, le=1_000_000, max_digits=12, decimal_places=2)


class RejectIn(BaseModel):
    admin_note: str | None = Field(None, max_length=2000)


@router.get("/requests/counts")
def request_counts(db: Session = Depends(get_db), current_user: User = Depends(manage)):
    pending = db.query(func.count(StaffRequest.id)).filter(StaffRequest.status == "pending").scalar()
    return {"pending": pending or 0}


@router.get("/requests")
def list_requests(
    status: Literal["pending", "approved", "rejected", "cancelled", "all"] = "pending",
    db: Session = Depends(get_db),
    current_user: User = Depends(manage),
):
    query = db.query(StaffRequest).options(selectinload(StaffRequest.user), selectinload(StaffRequest.reviewer))
    if status != "all":
        query = query.filter(StaffRequest.status == status)
    order = StaffRequest.created_at.asc() if status == "pending" else StaffRequest.created_at.desc()
    return [_request_row(r) for r in query.order_by(order).limit(300).all()]


def _pending(db: Session, request_id: int) -> StaffRequest:
    req = db.query(StaffRequest).filter(StaffRequest.id == request_id).with_for_update().first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status != "pending":
        raise HTTPException(status_code=409, detail="This request was already answered or cancelled")
    return req


@router.post("/requests/{request_id}/approve")
def approve_request(
    request_id: int, data: ApproveIn, db: Session = Depends(get_db), current_user: User = Depends(manage)
):
    req = _pending(db, request_id)
    if req.type == "leave":
        if data.leave_paid is None:
            raise HTTPException(status_code=422, detail="Choose paid or unpaid day off")
        req.leave_paid = data.leave_paid
    elif req.type == "advance":
        amount = money(data.amount_usd or req.amount_usd)
        installment = money(data.installment_usd or req.installment_usd or amount)
        if installment > amount:
            raise HTTPException(status_code=422, detail="The monthly cut can't be more than the amount")
        req.amount_usd, req.installment_usd = amount, installment
        db.add(StaffLoan(
            user_id=req.user_id,
            request_id=req.id,
            amount_usd=amount,
            installment_usd=installment,
            note=req.title[:300],
            loan_date=date.today(),
            created_by=current_user.id,
        ))
    req.status = "approved"
    req.admin_note = _clean(data.admin_note)
    req.reviewed_by = current_user.id
    req.reviewed_at = _now()
    db.commit()
    db.refresh(req)
    return _request_row(req)


@router.post("/requests/{request_id}/reject")
def reject_request(
    request_id: int, data: RejectIn, db: Session = Depends(get_db), current_user: User = Depends(manage)
):
    req = _pending(db, request_id)
    req.status = "rejected"
    req.admin_note = _clean(data.admin_note)
    req.reviewed_by = current_user.id
    req.reviewed_at = _now()
    db.commit()
    db.refresh(req)
    return _request_row(req)


# ---------------- Admin: employees, salaries, loans ----------------

class SalaryIn(BaseModel):
    monthly_salary_usd: Decimal = Field(ge=0, le=1_000_000, max_digits=12, decimal_places=2)


class LoanIn(BaseModel):
    user_id: int
    amount_usd: Decimal = Field(gt=0, le=1_000_000, max_digits=12, decimal_places=2)
    installment_usd: Decimal = Field(gt=0, le=1_000_000, max_digits=12, decimal_places=2)
    note: str | None = Field(None, max_length=300)
    loan_date: date | None = None


def _active_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")
    return user


@router.get("/employees")
def list_employees(db: Session = Depends(get_db), current_user: User = Depends(manage)):
    users = db.query(User).options(selectinload(User.role)).filter(User.is_active.is_(True)).all()
    salaries = {p.user_id: money(p.monthly_salary_usd) for p in db.query(EmployeePay).all()}
    owed: dict[int, Decimal] = {}
    for loan in _loans(db):
        owed[loan["user_id"]] = owed.get(loan["user_id"], ZERO) + Decimal(loan["remaining_usd"])
    pending = dict(
        db.query(StaffRequest.user_id, func.count(StaffRequest.id))
        .filter(StaffRequest.status == "pending")
        .group_by(StaffRequest.user_id)
        .all()
    )
    rows = [
        {
            "user_id": u.id,
            "full_name": u.full_name,
            "username": u.username,
            "role_name": u.role_name,
            "monthly_salary_usd": _s(salaries.get(u.id, ZERO)),
            "owed_usd": _s(owed.get(u.id, ZERO)),
            "pending_requests": pending.get(u.id, 0),
        }
        for u in users
    ]
    return sorted(rows, key=lambda r: r["full_name"].lower())


@router.put("/employees/{user_id}/salary")
def set_salary(user_id: int, data: SalaryIn, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    _active_user(db, user_id)
    pay = db.get(EmployeePay, user_id)
    if pay is None:
        pay = EmployeePay(user_id=user_id, monthly_salary_usd=money(data.monthly_salary_usd))
        db.add(pay)
    else:
        pay.monthly_salary_usd = money(data.monthly_salary_usd)
    db.commit()
    return {"user_id": user_id, "monthly_salary_usd": _s(pay.monthly_salary_usd)}


@router.get("/loans")
def list_loans(
    user_id: int | None = Query(None), db: Session = Depends(get_db), current_user: User = Depends(manage)
):
    return _loans(db, user_id)


@router.post("/loans", status_code=201)
def add_loan(data: LoanIn, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    _active_user(db, data.user_id)
    if data.installment_usd > data.amount_usd:
        raise HTTPException(status_code=422, detail="The monthly cut can't be more than the amount")
    loan = StaffLoan(
        user_id=data.user_id,
        amount_usd=money(data.amount_usd),
        installment_usd=money(data.installment_usd),
        note=_clean(data.note),
        loan_date=data.loan_date or date.today(),
        created_by=current_user.id,
    )
    db.add(loan)
    db.commit()
    return next(l for l in _loans(db, data.user_id) if l["id"] == loan.id)


@router.delete("/loans/{loan_id}", status_code=204)
def delete_loan(loan_id: int, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    loan = db.get(StaffLoan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if db.query(PayslipLoanDeduction.id).filter(PayslipLoanDeduction.loan_id == loan_id).first():
        raise HTTPException(status_code=409, detail="This loan is already on a payslip, so it can't be deleted")
    if loan.request_id:
        # The request goes back to "waiting" so it can be answered again
        req = db.get(StaffRequest, loan.request_id)
        if req:
            req.status, req.reviewed_by, req.reviewed_at = "pending", None, None
    db.delete(loan)
    db.commit()
    return Response(status_code=204)


# ---------------- Admin: payroll ----------------

class LoanCutIn(BaseModel):
    loan_id: int
    amount_usd: Decimal = Money


class PayslipIn(BaseModel):
    user_id: int
    month: str = Field(description="YYYY-MM")
    work_days: int = Field(DEFAULT_WORK_DAYS, ge=1, le=31)
    absent_days: Decimal = Field(ZERO, ge=0, le=31, max_digits=4, decimal_places=1)
    bonus_usd: Decimal = Money
    other_cut_usd: Decimal = Money
    note: str | None = Field(None, max_length=500)
    loan_cuts: list[LoanCutIn] = []
    # Leave out to use the employee's salary now
    base_salary_usd: Decimal | None = Field(None, ge=0, le=1_000_000, max_digits=12, decimal_places=2)


def _absence_cut(base: Decimal, work_days: int, absent_days: Decimal) -> Decimal:
    return min(base, money(base / Decimal(work_days) * absent_days))


def _suggest(db: Session, user: User, month: date, work_days: int) -> dict:
    """What the app proposes for a new payslip."""
    end = _month_end(month)
    today = date.today()
    base = _salary(db, user.id)

    # Days off approved in this month
    paid_days: set[date] = set()
    unpaid_days: set[date] = set()
    leaves = (
        db.query(StaffRequest)
        .filter(
            StaffRequest.user_id == user.id,
            StaffRequest.type == "leave",
            StaffRequest.status == "approved",
            StaffRequest.start_date <= end,
            StaffRequest.end_date >= month,
        )
        .all()
    )
    for leave in leaves:
        for d in _days(max(leave.start_date, month), min(leave.end_date, end)):
            (paid_days if leave.leave_paid else unpaid_days).add(d)
    unpaid_days -= paid_days

    # Days they checked in (shop's local dates)
    records = (
        db.query(Attendance.check_in_at)
        .filter(
            Attendance.user_id == user.id,
            Attendance.check_in_at >= datetime.combine(month, datetime.min.time()),
            Attendance.check_in_at < datetime.combine(end + timedelta(days=1), datetime.min.time()),
        )
        .all()
    )
    worked = {r[0].astimezone().date() for r in records}

    # Days with no check-in and no approved day off, beyond the normal days off.
    # Only suggested when the employee uses attendance this month at all.
    no_show = 0
    if worked and month <= today:
        last = min(end, today)
        elapsed = (last - month).days + 1
        days_in_month = (end - month).days + 1
        normal_off = max(0, days_in_month - work_days) * elapsed // days_in_month
        missing = [d for d in _days(month, last) if d not in worked and d not in paid_days and d not in unpaid_days]
        no_show = max(0, len(missing) - normal_off)

    absent = Decimal(len(unpaid_days) + no_show)
    absence_cut = _absence_cut(base, work_days, absent)

    # Loan cuts: the monthly cut, or what is left, for loans given by month end
    room = base - absence_cut
    cuts = []
    for loan in _loans(db, user.id):
        remaining = Decimal(loan["remaining_usd"])
        if remaining <= 0 or loan["loan_date"] > end:
            continue
        cut = min(Decimal(loan["installment_usd"]), remaining, max(ZERO, room))
        if cut > 0:
            cuts.append({"loan_id": loan["id"], "amount_usd": _s(cut)})
            room -= cut

    return {
        "base_salary_usd": _s(base),
        "work_days": work_days,
        "absent_days": str(absent),
        "paid_leave_days": len(paid_days),
        "unpaid_leave_days": len(unpaid_days),
        "no_show_days": no_show,
        "days_checked_in": len(worked),
        "loan_cuts": cuts,
    }


@router.get("/payroll")
def payroll(month: str = Query(..., description="YYYY-MM"), db: Session = Depends(get_db), current_user: User = Depends(manage)):
    start = _month_start(month)
    payslips = {
        p.user_id: p
        for p in db.query(Payslip)
        .options(selectinload(Payslip.user), selectinload(Payslip.loan_deductions))
        .filter(Payslip.month == start)
        .all()
    }
    last_work_days = (
        db.query(Payslip.work_days).filter(Payslip.month < start).order_by(Payslip.month.desc()).limit(1).scalar()
    ) or DEFAULT_WORK_DAYS

    users = db.query(User).options(selectinload(User.role)).filter(User.is_active.is_(True)).all()
    rows = []
    for user in users:
        p = payslips.pop(user.id, None)
        salary = _salary(db, user.id)
        if p is None and salary <= 0:
            continue  # no salary set: not on payroll
        rows.append({
            "user_id": user.id,
            "full_name": user.full_name,
            "role_name": user.role_name,
            "monthly_salary_usd": _s(salary),
            "payslip": _payslip_row(p) if p else None,
            "suggestion": _suggest(db, user, start, p.work_days if p else last_work_days),
        })
    # Payslips of employees who were turned off since
    for p in payslips.values():
        rows.append({
            "user_id": p.user_id,
            "full_name": p.user.full_name,
            "role_name": p.user.role_name,
            "monthly_salary_usd": _s(_salary(db, p.user_id)),
            "payslip": _payslip_row(p),
            "suggestion": None,
        })
    rows.sort(key=lambda r: r["full_name"].lower())
    return {"month": start, "loans": _loans(db), "rows": rows}


@router.post("/payslips")
def save_payslip(data: PayslipIn, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    """Create the month's payslip for an employee, or change it while it is a draft."""
    user = _active_user(db, data.user_id)
    month = _month_start(data.month)
    payslip = (
        db.query(Payslip).filter(Payslip.user_id == user.id, Payslip.month == month).with_for_update().first()
    )
    if payslip and payslip.status == "paid":
        raise HTTPException(status_code=409, detail="This payslip is already paid. Undo the payment to change it.")

    base = money(data.base_salary_usd) if data.base_salary_usd is not None else _salary(db, user.id)
    absence_cut = _absence_cut(base, data.work_days, data.absent_days)

    # Check each loan cut against what is still owed
    cuts = [c for c in data.loan_cuts if c.amount_usd > 0]
    if len({c.loan_id for c in cuts}) != len(cuts):
        raise HTTPException(status_code=422, detail="A loan is listed twice")
    loans = {l.id: l for l in db.query(StaffLoan).filter(StaffLoan.id.in_([c.loan_id for c in cuts])).all()}
    paid = _paid_back(db, list(loans), exclude_payslip=payslip.id if payslip else None)
    for c in cuts:
        loan = loans.get(c.loan_id)
        if not loan or loan.user_id != user.id:
            raise HTTPException(status_code=422, detail="That loan doesn't belong to this employee")
        remaining = money(loan.amount_usd) - paid.get(loan.id, ZERO)
        if money(c.amount_usd) > remaining:
            raise HTTPException(status_code=422, detail=f"The loan cut is more than the ${remaining} still owed")
    loan_cut = money(sum((c.amount_usd for c in cuts), ZERO))

    net = base - absence_cut - loan_cut - money(data.other_cut_usd) + money(data.bonus_usd)
    if net < 0:
        raise HTTPException(status_code=422, detail="The cuts are more than the salary. Lower the cuts.")

    if payslip is None:
        payslip = Payslip(user_id=user.id, month=month, status="draft", created_by=current_user.id)
        db.add(payslip)
    payslip.base_salary_usd = base
    payslip.work_days = data.work_days
    payslip.absent_days = data.absent_days
    payslip.absence_cut_usd = absence_cut
    payslip.loan_cut_usd = loan_cut
    payslip.bonus_usd = money(data.bonus_usd)
    payslip.other_cut_usd = money(data.other_cut_usd)
    payslip.net_usd = money(net)
    payslip.note = _clean(data.note)
    payslip.loan_deductions = [PayslipLoanDeduction(loan_id=c.loan_id, amount_usd=money(c.amount_usd)) for c in cuts]
    db.commit()
    db.refresh(payslip)
    return _payslip_row(payslip)


def _payslip(db: Session, payslip_id: int) -> Payslip:
    p = db.query(Payslip).filter(Payslip.id == payslip_id).with_for_update().first()
    if not p:
        raise HTTPException(status_code=404, detail="Payslip not found")
    return p


@router.post("/payslips/{payslip_id}/pay")
def mark_paid(payslip_id: int, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    p = _payslip(db, payslip_id)
    if p.status == "paid":
        raise HTTPException(status_code=409, detail="This payslip is already paid")
    # Lock the loans and check again: another payslip may have been paid since
    loan_ids = [d.loan_id for d in p.loan_deductions]
    loans = {l.id: l for l in db.query(StaffLoan).filter(StaffLoan.id.in_(loan_ids)).with_for_update().all()}
    paid = _paid_back(db, loan_ids)
    for d in p.loan_deductions:
        remaining = money(loans[d.loan_id].amount_usd) - paid.get(d.loan_id, ZERO)
        if money(d.amount_usd) > remaining:
            raise HTTPException(
                status_code=409, detail=f"A loan cut is more than the ${remaining} still owed. Edit the payslip first."
            )
    p.status = "paid"
    p.paid_at = _now()
    db.commit()
    db.refresh(p)
    return _payslip_row(p)


@router.post("/payslips/{payslip_id}/unpay")
def undo_paid(payslip_id: int, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    p = _payslip(db, payslip_id)
    if p.status != "paid":
        raise HTTPException(status_code=409, detail="This payslip is not paid")
    p.status = "draft"
    p.paid_at = None
    db.commit()
    db.refresh(p)
    return _payslip_row(p)


@router.delete("/payslips/{payslip_id}", status_code=204)
def delete_payslip(payslip_id: int, db: Session = Depends(get_db), current_user: User = Depends(manage)):
    p = _payslip(db, payslip_id)
    if p.status == "paid":
        raise HTTPException(status_code=409, detail="A paid payslip can't be deleted. Undo the payment first.")
    db.delete(p)
    db.commit()
    return Response(status_code=204)
