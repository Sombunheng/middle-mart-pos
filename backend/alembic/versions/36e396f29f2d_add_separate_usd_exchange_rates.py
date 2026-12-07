"""add separate USD exchange rates

Revision ID: 36e396f29f2d
Revises: bdaf9b54e20d
Create Date: 2026-11-25 16:38:54.546866
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "36e396f29f2d"
down_revision: Union[str, Sequence[str], None] = "bdaf9b54e20d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Preserve the old exchange-rate column and its existing values.
    # Make it nullable so new records can use the two new rate fields.
    op.alter_column(
        "exchange_rates",
        "usd_to_khr",
        existing_type=sa.Numeric(precision=10, scale=2),
        nullable=True,
    )

    # 2. Add the new exchange-rate fields.
    op.add_column(
        "exchange_rates",
        sa.Column(
            "usd_buy_rate",
            sa.Numeric(precision=10, scale=2),
            nullable=True,
        ),
    )

    op.add_column(
        "exchange_rates",
        sa.Column(
            "usd_sell_rate",
            sa.Numeric(precision=10, scale=2),
            nullable=True,
        ),
    )

    # 3. Add nullable snapshot fields to existing sales.
    op.add_column(
        "sales",
        sa.Column(
            "usd_buy_rate",
            sa.Numeric(precision=10, scale=2),
            nullable=True,
        ),
    )

    op.add_column(
        "sales",
        sa.Column(
            "usd_sell_rate",
            sa.Numeric(precision=10, scale=2),
            nullable=True,
        ),
    )

    # 4. Add constraints. NULL is allowed for historical records.
    op.create_check_constraint(
        "ck_exchange_rate_buy_positive",
        "exchange_rates",
        "usd_buy_rate IS NULL OR usd_buy_rate > 0",
    )

    op.create_check_constraint(
        "ck_exchange_rate_sell_positive",
        "exchange_rates",
        "usd_sell_rate IS NULL OR usd_sell_rate > 0",
    )

    op.create_check_constraint(
        "ck_sales_usd_buy_rate_positive",
        "sales",
        "usd_buy_rate IS NULL OR usd_buy_rate > 0",
    )

    op.create_check_constraint(
        "ck_sales_usd_sell_rate_positive",
        "sales",
        "usd_sell_rate IS NULL OR usd_sell_rate > 0",
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_sales_usd_sell_rate_positive",
        "sales",
        type_="check",
    )

    op.drop_constraint(
        "ck_sales_usd_buy_rate_positive",
        "sales",
        type_="check",
    )

    op.drop_constraint(
        "ck_exchange_rate_sell_positive",
        "exchange_rates",
        type_="check",
    )

    op.drop_constraint(
        "ck_exchange_rate_buy_positive",
        "exchange_rates",
        type_="check",
    )

    op.drop_column("sales", "usd_sell_rate")
    op.drop_column("sales", "usd_buy_rate")

    op.drop_column("exchange_rates", "usd_sell_rate")
    op.drop_column("exchange_rates", "usd_buy_rate")

    # Restore the old column's NOT NULL requirement.
    # This requires every exchange_rates row to have usd_to_khr.
    op.alter_column(
        "exchange_rates",
        "usd_to_khr",
        existing_type=sa.Numeric(precision=10, scale=2),
        nullable=False,
    )