"""add shop_settings.telegram_url

Revision ID: e5a7c9d1f3b6
Revises: d4f6b8c0e2a5
Create Date: 2026-12-06 02:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e5a7c9d1f3b6'
down_revision: Union[str, Sequence[str], None] = 'd4f6b8c0e2a5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('shop_settings', sa.Column('telegram_url', sa.String(length=300), nullable=True))


def downgrade() -> None:
    op.drop_column('shop_settings', 'telegram_url')
