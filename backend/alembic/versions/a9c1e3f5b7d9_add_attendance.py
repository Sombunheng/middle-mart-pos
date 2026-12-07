"""add attendance table

Revision ID: a9c1e3f5b7d9
Revises: f8b0d2e4a6c8
Create Date: 2026-12-07 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a9c1e3f5b7d9'
down_revision: Union[str, Sequence[str], None] = 'f8b0d2e4a6c8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'attendance',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('check_in_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('check_out_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('check_in_ip', sa.String(length=45), nullable=True),
        sa.Column('check_out_ip', sa.String(length=45), nullable=True),
    )
    op.create_index('ix_attendance_check_in_at', 'attendance', ['check_in_at'])
    op.create_index('ix_attendance_user_check_in', 'attendance', ['user_id', 'check_in_at'])


def downgrade() -> None:
    op.drop_index('ix_attendance_user_check_in', table_name='attendance')
    op.drop_index('ix_attendance_check_in_at', table_name='attendance')
    op.drop_table('attendance')
