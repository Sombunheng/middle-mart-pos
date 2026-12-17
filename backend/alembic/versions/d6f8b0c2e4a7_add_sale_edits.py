"""edit invoices in place: sale_edits table, payments.shift_id

Revision ID: d6f8b0c2e4a7
Revises: a3c5e7f9b1d2
Create Date: 2026-12-17 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd6f8b0c2e4a7'
down_revision: Union[str, Sequence[str], None] = 'a3c5e7f9b1d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('payments', sa.Column('shift_id', sa.Integer(), sa.ForeignKey('shifts.id'), nullable=True))
    op.create_table(
        'sale_edits',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('sale_id', sa.Integer(), sa.ForeignKey('sales.id'), nullable=False, index=True),
        sa.Column('shift_id', sa.Integer(), sa.ForeignKey('shifts.id'), nullable=True, index=True),
        sa.Column('edited_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('edited_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('reason', sa.Text(), nullable=True),
        sa.Column('old_total_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('new_total_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('old_debt_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('new_debt_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('old_items', sa.Text(), nullable=False, server_default=''),
        sa.Column('change_currency', sa.String(3), nullable=False, server_default='USD'),
        sa.Column('change_amount', sa.Numeric(14, 2), nullable=False, server_default='0'),
        sa.CheckConstraint("change_currency IN ('USD', 'KHR')", name='ck_sale_edits_change_currency'),
        sa.CheckConstraint('change_amount >= 0', name='ck_sale_edits_change_nonneg'),
    )


def downgrade() -> None:
    op.drop_table('sale_edits')
    op.drop_column('payments', 'shift_id')
