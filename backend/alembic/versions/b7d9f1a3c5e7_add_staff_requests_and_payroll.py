"""add staff requests, salaries, loans and payslips

Revision ID: b7d9f1a3c5e7
Revises: c2173c60a705
Create Date: 2026-12-17 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7d9f1a3c5e7'
down_revision: Union[str, Sequence[str], None] = 'c2173c60a705'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'employee_pay',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('monthly_salary_usd', sa.Numeric(12, 2), nullable=False, server_default='0'),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint('monthly_salary_usd >= 0', name='ck_employee_pay_salary_nonneg'),
    )

    op.create_table(
        'staff_requests',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('type', sa.String(length=20), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='pending'),
        sa.Column('title', sa.String(length=150), nullable=False),
        sa.Column('message', sa.Text(), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=True),
        sa.Column('end_date', sa.Date(), nullable=True),
        sa.Column('leave_paid', sa.Boolean(), nullable=True),
        sa.Column('amount_usd', sa.Numeric(12, 2), nullable=True),
        sa.Column('installment_usd', sa.Numeric(12, 2), nullable=True),
        sa.Column('admin_note', sa.Text(), nullable=True),
        sa.Column('reviewed_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("type IN ('leave', 'advance', 'problem')", name='ck_staff_requests_type'),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'cancelled')", name='ck_staff_requests_status'
        ),
        sa.CheckConstraint(
            "type != 'leave' OR (start_date IS NOT NULL AND end_date IS NOT NULL AND end_date >= start_date)",
            name='ck_staff_requests_leave_dates',
        ),
        sa.CheckConstraint("type != 'advance' OR amount_usd > 0", name='ck_staff_requests_advance_amount'),
    )
    op.create_index('ix_staff_requests_user_id', 'staff_requests', ['user_id'])
    op.create_index('ix_staff_requests_status', 'staff_requests', ['status'])
    op.create_index('ix_staff_requests_created_at', 'staff_requests', ['created_at'])

    op.create_table(
        'staff_loans',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('request_id', sa.Integer(), sa.ForeignKey('staff_requests.id'), nullable=True, unique=True),
        sa.Column('amount_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('installment_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('note', sa.String(length=300), nullable=True),
        sa.Column('loan_date', sa.Date(), nullable=False),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint('amount_usd > 0', name='ck_staff_loans_amount_pos'),
        sa.CheckConstraint('installment_usd > 0', name='ck_staff_loans_installment_pos'),
    )
    op.create_index('ix_staff_loans_user_id', 'staff_loans', ['user_id'])

    op.create_table(
        'payslips',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('month', sa.Date(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='draft'),
        sa.Column('base_salary_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('work_days', sa.Integer(), nullable=False, server_default='26'),
        sa.Column('absent_days', sa.Numeric(5, 1), nullable=False, server_default='0'),
        sa.Column('absence_cut_usd', sa.Numeric(12, 2), nullable=False, server_default='0'),
        sa.Column('loan_cut_usd', sa.Numeric(12, 2), nullable=False, server_default='0'),
        sa.Column('bonus_usd', sa.Numeric(12, 2), nullable=False, server_default='0'),
        sa.Column('other_cut_usd', sa.Numeric(12, 2), nullable=False, server_default='0'),
        sa.Column('net_usd', sa.Numeric(12, 2), nullable=False),
        sa.Column('note', sa.String(length=500), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint('user_id', 'month', name='uq_payslips_user_month'),
        sa.CheckConstraint("status IN ('draft', 'paid')", name='ck_payslips_status'),
        sa.CheckConstraint('work_days > 0', name='ck_payslips_work_days_pos'),
        sa.CheckConstraint('absent_days >= 0', name='ck_payslips_absent_nonneg'),
        sa.CheckConstraint('net_usd >= 0', name='ck_payslips_net_nonneg'),
    )
    op.create_index('ix_payslips_user_id', 'payslips', ['user_id'])
    op.create_index('ix_payslips_month', 'payslips', ['month'])

    op.create_table(
        'payslip_loan_deductions',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('payslip_id', sa.Integer(), sa.ForeignKey('payslips.id', ondelete='CASCADE'), nullable=False),
        sa.Column('loan_id', sa.Integer(), sa.ForeignKey('staff_loans.id'), nullable=False),
        sa.Column('amount_usd', sa.Numeric(12, 2), nullable=False),
        sa.UniqueConstraint('payslip_id', 'loan_id', name='uq_payslip_loan'),
        sa.CheckConstraint('amount_usd > 0', name='ck_payslip_loan_amount_pos'),
    )
    op.create_index('ix_payslip_loan_deductions_loan_id', 'payslip_loan_deductions', ['loan_id'])


def downgrade() -> None:
    op.drop_index('ix_payslip_loan_deductions_loan_id', table_name='payslip_loan_deductions')
    op.drop_table('payslip_loan_deductions')
    op.drop_index('ix_payslips_month', table_name='payslips')
    op.drop_index('ix_payslips_user_id', table_name='payslips')
    op.drop_table('payslips')
    op.drop_index('ix_staff_loans_user_id', table_name='staff_loans')
    op.drop_table('staff_loans')
    op.drop_index('ix_staff_requests_created_at', table_name='staff_requests')
    op.drop_index('ix_staff_requests_status', table_name='staff_requests')
    op.drop_index('ix_staff_requests_user_id', table_name='staff_requests')
    op.drop_table('staff_requests')
    op.drop_table('employee_pay')
