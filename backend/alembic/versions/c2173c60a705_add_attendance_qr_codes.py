"""add attendance_qr_codes table (one-time attendance QR codes)

Revision ID: c2173c60a705
Revises: a9c1e3f5b7d9
Create Date: 2026-12-07 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c2173c60a705'
down_revision: Union[str, Sequence[str], None] = 'a9c1e3f5b7d9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'attendance_qr_codes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('code', sa.String(length=40), nullable=False, unique=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('claimed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('claimed_ip', sa.String(length=45), nullable=True),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('used_by_user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
    )
    op.create_index('ix_attendance_qr_codes_created_at', 'attendance_qr_codes', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_attendance_qr_codes_created_at', table_name='attendance_qr_codes')
    op.drop_table('attendance_qr_codes')
