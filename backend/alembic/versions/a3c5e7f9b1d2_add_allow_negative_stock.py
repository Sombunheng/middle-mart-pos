"""add shop_settings.allow_negative_stock

Revision ID: a3c5e7f9b1d2
Revises: b7d9f1a3c5e7
Create Date: 2026-12-17 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a3c5e7f9b1d2'
down_revision: Union[str, Sequence[str], None] = 'b7d9f1a3c5e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'shop_settings',
        sa.Column('allow_negative_stock', sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column('shop_settings', 'allow_negative_stock')
