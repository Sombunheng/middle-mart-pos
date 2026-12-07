"""add roles.permissions and users.permissions

Revision ID: f8b0d2e4a6c8
Revises: e5a7c9d1f3b6
Create Date: 2026-12-07 16:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f8b0d2e4a6c8'
down_revision: Union[str, Sequence[str], None] = 'e5a7c9d1f3b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # NULL means "use the default": the role's built-in set, or the role's set for a user.
    op.add_column('roles', sa.Column('permissions', sa.JSON(), nullable=True))
    op.add_column('users', sa.Column('permissions', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'permissions')
    op.drop_column('roles', 'permissions')
