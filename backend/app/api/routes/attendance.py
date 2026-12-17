"""
Staff attendance by QR code.

A shop screen shows a QR code (needs the "attendance.display" permission).
Each code works only once: the first phone that opens the link claims it,
and the shop screen switches to a new code within a couple of seconds. The
phone gets a short-lived ticket for one check-in or check-out. Codes nobody
scans are replaced every minute, so an old photo of the screen is useless.
"""

import hashlib
import hmac
import secrets
import socket
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, require_permission
from app.core.config import SECRET_KEY
from app.core.database import get_db
from app.models.attendance import Attendance, AttendanceQrCode
from app.models.user import User
from app.services import telegram_service

router = APIRouter(prefix="/attendance", tags=["Attendance"])

# An unscanned code is replaced after this long
CODE_LIFETIME = timedelta(seconds=60)
# Extra time to open a code, for phones that scan just before the screen changes
CODE_GRACE = timedelta(seconds=15)
# After opening the link, how long the phone has to log in and check in/out
TICKET_LIFETIME = timedelta(minutes=5)
# Old codes are deleted after this long
KEEP_CODES = timedelta(days=2)
# A check-in with no check-out after this long is treated as "forgot to check out".
STALE_AFTER = timedelta(hours=16)
MAX_DAYS = 366

USED_MESSAGE = "This QR code was already used. Scan the new code on the shop screen."
EXPIRED_MESSAGE = "This QR code has expired. Scan the code on the shop screen again."
INVALID_MESSAGE = "This is not the shop's attendance QR code"


# ---------------- QR code ----------------

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _local(moment: datetime) -> datetime:
    """A stored time in the shop computer's own time zone, for messages."""
    return moment.astimezone()


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _lan_ip() -> str | None:
    """This computer's address on the shop network, for the QR link."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))  # no packet is sent
            ip = s.getsockname()[0]
        return None if ip.startswith("127.") else ip
    except OSError:
        return None


def _sign_ticket(code_id: int, expires: int) -> str:
    return hmac.new(SECRET_KEY.encode(), f"attendance-ticket:{code_id}:{expires}".encode(), hashlib.sha256).hexdigest()[:24]


def _make_ticket(code_id: int, expires_at: datetime) -> str:
    expires = int(expires_at.timestamp())
    return f"{code_id}.{expires}.{_sign_ticket(code_id, expires)}"


def use_ticket(db: Session, ticket: str, user: User) -> AttendanceQrCode:
    """Check the phone's ticket and mark its QR code as used (saved with the caller's commit)."""
    try:
        code_id_text, expires_text, signature = ticket.split(".", 2)
        code_id, expires = int(code_id_text), int(expires_text)
    except (AttributeError, ValueError):
        raise HTTPException(status_code=400, detail=INVALID_MESSAGE)
    if not hmac.compare_digest(signature, _sign_ticket(code_id, expires)):
        raise HTTPException(status_code=400, detail=INVALID_MESSAGE)
    if expires < _now().timestamp():
        raise HTTPException(status_code=400, detail=EXPIRED_MESSAGE)
    code = db.query(AttendanceQrCode).filter(AttendanceQrCode.id == code_id).with_for_update().first()
    if code is None:
        raise HTTPException(status_code=400, detail=EXPIRED_MESSAGE)
    if code.used_at is not None:
        raise HTTPException(status_code=409, detail=USED_MESSAGE)
    code.used_at = _now()
    code.used_by_user_id = user.id
    return code


@router.get("/qr")
def qr_code(
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("attendance.display")),
):
    """The code the shop screen should show now. The screen asks every couple of
    seconds, so it changes soon after someone scans it."""
    now = _now()
    code = (
        db.query(AttendanceQrCode)
        .filter(AttendanceQrCode.claimed_at.is_(None), AttendanceQrCode.created_at > now - CODE_LIFETIME)
        .order_by(AttendanceQrCode.created_at.desc())
        .first()
    )
    if code is None:
        db.query(AttendanceQrCode).filter(AttendanceQrCode.created_at < now - KEEP_CODES).delete(
            synchronize_session=False
        )
        code = AttendanceQrCode(code=secrets.token_urlsafe(18), created_at=now)
        db.add(code)
        db.commit()
        db.refresh(code)
    return {
        "token": code.code,
        "expires_at": code.created_at + CODE_LIFETIME,
        "lan_ip": _lan_ip(),
    }


class ClaimData(BaseModel):
    token: str = Field(min_length=3, max_length=100)


@router.post("/claim")
def claim_code(data: ClaimData, request: Request, db: Session = Depends(get_db)):
    """Called by the phone as soon as it opens the QR link. The first phone wins;
    the code then can't be used by anyone else (e.g. from a shared photo)."""
    code = db.query(AttendanceQrCode).filter(AttendanceQrCode.code == data.token).with_for_update().first()
    if code is None:
        raise HTTPException(status_code=400, detail=INVALID_MESSAGE)
    if code.claimed_at is not None:
        raise HTTPException(status_code=409, detail=USED_MESSAGE)
    now = _now()
    if code.created_at < now - CODE_LIFETIME - CODE_GRACE:
        raise HTTPException(status_code=400, detail=EXPIRED_MESSAGE)
    code.claimed_at = now
    code.claimed_ip = _client_ip(request)
    expires_at = now + TICKET_LIFETIME
    db.commit()
    return {"ticket": _make_ticket(code.id, expires_at), "expires_at": expires_at}


# ---------------- Check in / out ----------------

class ScanData(BaseModel):
    # The ticket the phone got from /attendance/claim
    token: str = Field(min_length=3, max_length=100)


def _open_record(db: Session, user_id: int, for_update: bool = False) -> Attendance | None:
    query = db.query(Attendance).filter(
        Attendance.user_id == user_id,
        Attendance.check_out_at.is_(None),
        Attendance.check_in_at > _now() - STALE_AFTER,
    )
    if for_update:
        query = query.with_for_update()
    return query.order_by(Attendance.check_in_at.desc()).first()


def _minutes(record: Attendance) -> int | None:
    if record.check_out_at is None:
        return None
    return max(0, int((record.check_out_at - record.check_in_at).total_seconds() // 60))


def _row(record: Attendance) -> dict:
    stale = record.check_out_at is None and record.check_in_at <= _now() - STALE_AFTER
    return {
        "id": record.id,
        "user_id": record.user_id,
        "full_name": record.user.full_name if record.user else None,
        "role_name": record.user.role_name if record.user else None,
        "check_in_at": record.check_in_at,
        "check_out_at": record.check_out_at,
        "minutes": _minutes(record),
        # True if they checked in but never checked out
        "missing_check_out": stale,
        "check_in_ip": record.check_in_ip,
        "check_out_ip": record.check_out_ip,
    }


@router.get("/me")
def my_attendance(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    open_record = _open_record(db, current_user.id)
    recent = (
        db.query(Attendance)
        .options(selectinload(Attendance.user))
        .filter(Attendance.user_id == current_user.id)
        .order_by(Attendance.check_in_at.desc())
        .limit(10)
        .all()
    )
    return {"open": _row(open_record) if open_record else None, "recent": [_row(r) for r in recent]}


@router.post("/check-in", status_code=201)
def check_in(
    data: ScanData,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    use_ticket(db, data.token, current_user)
    # Lock the user row so two quick scans can't make two check-ins
    db.query(User).filter(User.id == current_user.id).with_for_update().first()
    existing = _open_record(db, current_user.id)
    if existing:
        raise HTTPException(status_code=409, detail="You are already checked in. Check out first.")
    record = Attendance(user_id=current_user.id, check_in_at=_now(), check_in_ip=_client_ip(request))
    db.add(record)
    db.commit()
    db.refresh(record)
    telegram_service.notify(
        f"🟢 Check in: {current_user.full_name}\n🕒 {_local(record.check_in_at):%H:%M} · {_local(record.check_in_at):%d %b %Y}"
    )
    return _row(record)


@router.post("/check-out")
def check_out(
    data: ScanData,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    use_ticket(db, data.token, current_user)
    record = _open_record(db, current_user.id, for_update=True)
    if not record:
        raise HTTPException(status_code=409, detail="You are not checked in.")
    record.check_out_at = _now()
    record.check_out_ip = _client_ip(request)
    db.commit()
    db.refresh(record)
    worked = _minutes(record) or 0
    telegram_service.notify(
        f"🔴 Check out: {current_user.full_name}\n🕒 {_local(record.check_out_at):%H:%M} · {_local(record.check_out_at):%d %b %Y}"
        f"\n⏱ Worked {worked // 60}h {worked % 60:02d}m (from {_local(record.check_in_at):%H:%M})"
    )
    return _row(record)


# ---------------- Attendance list (managers) ----------------

@router.get("/")
def list_attendance(
    start: date = Query(..., description="First day, YYYY-MM-DD"),
    end: date = Query(..., description="Last day (included), YYYY-MM-DD"),
    user_id: int | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(require_permission("attendance.view")),
):
    if end < start:
        raise HTTPException(status_code=422, detail="End date must be on or after the start date")
    if (end - start).days + 1 > MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Pick a range of at most {MAX_DAYS} days")

    # Naive local midnight; the database session runs in the shop's timezone.
    query = (
        db.query(Attendance)
        .options(selectinload(Attendance.user))
        .filter(
            Attendance.check_in_at >= datetime.combine(start, datetime.min.time()),
            Attendance.check_in_at < datetime.combine(end + timedelta(days=1), datetime.min.time()),
        )
    )
    if user_id is not None:
        query = query.filter(Attendance.user_id == user_id)
    records = query.order_by(Attendance.check_in_at.desc()).all()

    # Who is at work right now (regardless of the dates picked)
    here_now = (
        db.query(Attendance)
        .options(selectinload(Attendance.user))
        .filter(Attendance.check_out_at.is_(None), Attendance.check_in_at > _now() - STALE_AFTER)
        .order_by(Attendance.check_in_at)
        .all()
    )

    # Totals per person for the dates picked
    totals: dict[int, dict] = {}
    for r in records:
        t = totals.setdefault(
            r.user_id,
            {"user_id": r.user_id, "full_name": r.user.full_name, "role_name": r.user.role_name,
             "days": set(), "minutes": 0, "missing_check_outs": 0},
        )
        t["days"].add(r.check_in_at.astimezone().date())
        t["minutes"] += _minutes(r) or 0
        if _row(r)["missing_check_out"]:
            t["missing_check_outs"] += 1

    return {
        "records": [_row(r) for r in records],
        "here_now": [_row(r) for r in here_now],
        "totals": sorted(
            ({**t, "days": len(t["days"])} for t in totals.values()), key=lambda t: t["full_name"].lower()
        ),
    }
