"""add shop_settings

Revision ID: c3e5a7b9d1f4
Revises: b2d4f6a8c0e1
Create Date: 2026-12-06 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c3e5a7b9d1f4'
down_revision: Union[str, Sequence[str], None] = 'b2d4f6a8c0e1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    table = op.create_table(
        'shop_settings',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name_en', sa.String(length=150), nullable=False),
        sa.Column('name_km', sa.String(length=150), nullable=False),
        sa.Column('address', sa.String(length=300), nullable=False),
        sa.Column('phone', sa.String(length=100), nullable=False),
        sa.Column('receipt_footer', sa.Text(), nullable=True),
        sa.Column('big_invoice_min_usd', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint('id = 1', name='ck_shop_settings_single_row'),
        sa.CheckConstraint('big_invoice_min_usd >= 0', name='ck_shop_settings_big_invoice_nonneg'),
        sa.PrimaryKeyConstraint('id'),
    )
    # Start with the values that used to be hard-coded in frontend/src/config/shop.ts
    op.bulk_insert(table, [{
        'id': 1,
        'name_en': 'MIDDLE MART',
        'name_km': 'មីឌល ម៉ាត',
        'address': 'Your shop address, Phnom Penh',
        'phone': '012 345 678',
        'receipt_footer': None,
        'big_invoice_min_usd': 50,
    }])


def downgrade() -> None:
    op.drop_table('shop_settings')
