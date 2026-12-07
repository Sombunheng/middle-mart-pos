
"""fix sale item product foreign key and add product specification

Revision ID: 205fb94335d5
Revises: 2097de4895ed
Create Date: 2026-11-18 17:39:02.336809
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "205fb94335d5"
down_revision: Union[str, Sequence[str], None] = "2097de4895ed"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    # 1. Create product_variants table
    op.create_table(
        "product_variants",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("sku", sa.String(50), nullable=False),
        sa.Column("barcode", sa.String(100), nullable=True),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("min_stock_base", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("barcode"),
        sa.UniqueConstraint(
            "product_id",
            "name",
            name="uq_product_variant_name",
        ),
        sa.UniqueConstraint("sku"),
    )

    op.create_index(
        "ix_product_variants_product_id",
        "product_variants",
        ["product_id"],
    )

    # 2. Add customer fields
    op.add_column(
        "customers",
        sa.Column("location", sa.String(500), nullable=True),
    )
    op.add_column(
        "customers",
        sa.Column("profile_image", sa.String(500), nullable=True),
    )
    op.add_column(
        "customers",
        sa.Column("bank_name", sa.String(100), nullable=True),
    )

    # 3. Create a default variant for every existing product
    op.execute("""
        INSERT INTO product_variants
            (product_id, name, sku, barcode, image_url,
             min_stock_base, is_active)
        SELECT
            id,
            'Default',
            sku,
            NULL,
            NULL,
            0,
            TRUE
        FROM products
    """)

    # 4. Add nullable variant_id columns first
    op.add_column(
        "purchase_items",
        sa.Column("variant_id", sa.Integer(), nullable=True),
    )

    op.add_column(
        "sale_items",
        sa.Column("variant_id", sa.Integer(), nullable=True),
    )

    op.add_column(
        "stock_movements",
        sa.Column("variant_id", sa.Integer(), nullable=True),
    )

    # 5. Copy the existing product relationships to variant_id
    op.execute("""
        UPDATE purchase_items pi
        SET variant_id = pv.id
        FROM product_variants pv
        WHERE pv.product_id = pi.product_id
    """)

    op.execute("""
        UPDATE sale_items si
        SET variant_id = pv.id
        FROM product_variants pv
        WHERE pv.product_id = si.product_id
    """)

    op.execute("""
        UPDATE stock_movements sm
        SET variant_id = pv.id
        FROM product_variants pv
        WHERE pv.product_id = sm.product_id
    """)

    # 6. Make variant_id NOT NULL after backfilling
    op.alter_column(
        "purchase_items",
        "variant_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "sale_items",
        "variant_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "stock_movements",
        "variant_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    # 7. Add variant foreign keys
    op.create_foreign_key(
        "fk_purchase_items_variant_id_product_variants",
        "purchase_items",
        "product_variants",
        ["variant_id"],
        ["id"],
    )

    op.create_foreign_key(
        "fk_sale_items_variant_id_product_variants",
        "sale_items",
        "product_variants",
        ["variant_id"],
        ["id"],
    )

    op.create_foreign_key(
        "fk_stock_movements_variant_id_product_variants",
        "stock_movements",
        "product_variants",
        ["variant_id"],
        ["id"],
    )

    # 8. Create indexes
    op.create_index(
        "ix_purchase_items_purchase_id",
        "purchase_items",
        ["purchase_id"],
    )

    op.create_index(
        "ix_purchase_items_variant_id",
        "purchase_items",
        ["variant_id"],
    )

    op.create_index(
        "ix_sale_items_sale_id",
        "sale_items",
        ["sale_id"],
    )

    op.create_index(
        "ix_sale_items_variant_id",
        "sale_items",
        ["variant_id"],
    )

    op.drop_index(
        "ix_stock_movements_product_id",
        table_name="stock_movements",
    )

    op.create_index(
        "ix_stock_movements_variant_created",
        "stock_movements",
        ["variant_id", "created_at"],
    )

    op.create_index(
        "ix_stock_movements_variant_id",
        "stock_movements",
        ["variant_id"],
    )

    # 9. Drop old product foreign keys
    op.drop_constraint(
        "purchase_items_product_id_fkey",
        "purchase_items",
        type_="foreignkey",
    )

    op.drop_constraint(
        "sale_items_product_id_fkey",
        "sale_items",
        type_="foreignkey",
    )

    op.drop_constraint(
        "stock_movements_product_id_fkey",
        "stock_movements",
        type_="foreignkey",
    )

    # 10. Drop old product_id columns
    op.drop_column("purchase_items", "product_id")
    op.drop_column("sale_items", "product_id")
    op.drop_column("stock_movements", "product_id")


def downgrade() -> None:

    # Restore old product_id columns
    op.add_column(
        "purchase_items",
        sa.Column("product_id", sa.Integer(), nullable=True),
    )

    op.add_column(
        "sale_items",
        sa.Column("product_id", sa.Integer(), nullable=True),
    )

    op.add_column(
        "stock_movements",
        sa.Column("product_id", sa.Integer(), nullable=True),
    )

    # Restore product IDs using each variant's parent product
    op.execute("""
        UPDATE purchase_items pi
        SET product_id = pv.product_id
        FROM product_variants pv
        WHERE pi.variant_id = pv.id
    """)

    op.execute("""
        UPDATE sale_items si
        SET product_id = pv.product_id
        FROM product_variants pv
        WHERE si.variant_id = pv.id
    """)

    op.execute("""
        UPDATE stock_movements sm
        SET product_id = pv.product_id
        FROM product_variants pv
        WHERE sm.variant_id = pv.id
    """)

    # Make restored columns required
    op.alter_column(
        "purchase_items",
        "product_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "sale_items",
        "product_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "stock_movements",
        "product_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    # Restore old product foreign keys
    op.create_foreign_key(
        "purchase_items_product_id_fkey",
        "purchase_items",
        "products",
        ["product_id"],
        ["id"],
    )

    op.create_foreign_key(
        "sale_items_product_id_fkey",
        "sale_items",
        "products",
        ["product_id"],
        ["id"],
    )

    op.create_foreign_key(
        "stock_movements_product_id_fkey",
        "stock_movements",
        "products",
        ["product_id"],
        ["id"],
    )

    # Remove variant foreign keys
    op.drop_constraint(
        "fk_purchase_items_variant_id_product_variants",
        "purchase_items",
        type_="foreignkey",
    )

    op.drop_constraint(
        "fk_sale_items_variant_id_product_variants",
        "sale_items",
        type_="foreignkey",
    )

    op.drop_constraint(
        "fk_stock_movements_variant_id_product_variants",
        "stock_movements",
        type_="foreignkey",
    )

    # Remove variant indexes
    op.drop_index(
        "ix_purchase_items_variant_id",
        table_name="purchase_items",
    )

    op.drop_index(
        "ix_purchase_items_purchase_id",
        table_name="purchase_items",
    )

    op.drop_index(
        "ix_sale_items_variant_id",
        table_name="sale_items",
    )

    op.drop_index(
        "ix_sale_items_sale_id",
        table_name="sale_items",
    )

    op.drop_index(
        "ix_stock_movements_variant_id",
        table_name="stock_movements",
    )

    op.drop_index(
        "ix_stock_movements_variant_created",
        table_name="stock_movements",
    )

    # Restore stock movement product index
    op.create_index(
        "ix_stock_movements_product_id",
        "stock_movements",
        ["product_id"],
    )

    # Remove variant columns
    op.drop_column("purchase_items", "variant_id")
    op.drop_column("sale_items", "variant_id")
    op.drop_column("stock_movements", "variant_id")

    # Remove customer fields
    op.drop_column("customers", "bank_name")
    op.drop_column("customers", "profile_image")
    op.drop_column("customers", "location")

    # Remove product variants
    op.drop_index(
        "ix_product_variants_product_id",
        table_name="product_variants",
    )

    op.drop_table("product_variants")
