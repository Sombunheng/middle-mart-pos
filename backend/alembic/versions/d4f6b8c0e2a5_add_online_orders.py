"""add online orders and customer logins

Revision ID: d4f6b8c0e2a5
Revises: c3e5a7b9d1f4
Create Date: 2026-12-06 01:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4f6b8c0e2a5'
down_revision: Union[str, Sequence[str], None] = 'c3e5a7b9d1f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('customers', sa.Column('password_hash', sa.String(length=255), nullable=True))
    op.add_column('customers', sa.Column('registered_at', sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        'online_orders',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('order_no', sa.String(length=50), nullable=False),
        sa.Column('customer_id', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('fulfillment', sa.String(length=20), nullable=False),
        sa.Column('contact_name', sa.String(length=150), nullable=False),
        sa.Column('phone', sa.String(length=30), nullable=False),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('map_url', sa.String(length=500), nullable=True),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('subtotal_usd', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('sale_id', sa.Integer(), nullable=True),
        sa.Column('cancel_reason', sa.Text(), nullable=True),
        sa.Column('handled_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'confirmed', 'ready', 'completed', 'cancelled')",
            name='ck_online_orders_status',
        ),
        sa.CheckConstraint("fulfillment IN ('delivery', 'pickup')", name='ck_online_orders_fulfillment'),
        sa.CheckConstraint('subtotal_usd >= 0', name='ck_online_orders_subtotal_nonneg'),
        sa.ForeignKeyConstraint(['customer_id'], ['customers.id']),
        sa.ForeignKeyConstraint(['sale_id'], ['sales.id']),
        sa.ForeignKeyConstraint(['handled_by'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('order_no'),
        sa.UniqueConstraint('sale_id'),
    )
    op.create_index('ix_online_orders_customer_id', 'online_orders', ['customer_id'])
    op.create_index('ix_online_orders_status', 'online_orders', ['status'])
    op.create_index('ix_online_orders_created_at', 'online_orders', ['created_at'])

    op.create_table(
        'online_order_items',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('order_id', sa.Integer(), nullable=False),
        sa.Column('variant_id', sa.Integer(), nullable=False),
        sa.Column('product_unit_id', sa.Integer(), nullable=False),
        sa.Column('qty', sa.Integer(), nullable=False),
        sa.Column('unit_price_usd', sa.Numeric(precision=12, scale=4), nullable=False),
        sa.Column('line_total_usd', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.CheckConstraint('qty > 0', name='ck_online_order_items_qty'),
        sa.CheckConstraint('unit_price_usd >= 0', name='ck_online_order_items_price'),
        sa.ForeignKeyConstraint(['order_id'], ['online_orders.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['variant_id'], ['product_variants.id']),
        sa.ForeignKeyConstraint(['product_unit_id'], ['product_units.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_online_order_items_order_id', 'online_order_items', ['order_id'])


def downgrade() -> None:
    op.drop_index('ix_online_order_items_order_id', table_name='online_order_items')
    op.drop_table('online_order_items')
    op.drop_index('ix_online_orders_created_at', table_name='online_orders')
    op.drop_index('ix_online_orders_status', table_name='online_orders')
    op.drop_index('ix_online_orders_customer_id', table_name='online_orders')
    op.drop_table('online_orders')
    op.drop_column('customers', 'registered_at')
    op.drop_column('customers', 'password_hash')
