from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Attendance(Base):
    """One work period of a staff member: from check-in to check-out.

    Staff check in and out by scanning the shop's attendance QR code with
    their phone. check_out_at stays empty while they are still at work
    (or if they forgot to check out).
    """

    __tablename__ = "attendance"
    __table_args__ = (Index("ix_attendance_user_check_in", "user_id", "check_in_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    check_in_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    check_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Network address of the phone, to help spot check-ins from outside the shop
    check_in_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    check_out_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)

    user: Mapped["User"] = relationship()


class AttendanceQrCode(Base):
    """One code shown in the shop's attendance QR code.

    Each code works once: the first phone that opens it claims it (and the
    shop screen then shows a new code), and it can then be used for one
    check-in or check-out.
    """

    __tablename__ = "attendance_qr_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True
    )
    # When a phone opened the QR link
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    claimed_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    # When it was used to check in or out, and by whom
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    used_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
