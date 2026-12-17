export type RequestType = 'leave' | 'advance' | 'problem'
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface StaffRequest {
  id: number
  user_id: number
  full_name: string | null
  type: RequestType
  status: RequestStatus
  title: string
  message: string | null
  start_date: string | null
  end_date: string | null
  days: number | null
  /** Set when a day off is approved: paid days are not cut from salary */
  leave_paid: boolean | null
  amount_usd: string | null
  installment_usd: string | null
  admin_note: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  created_at: string
}

export interface NewRequest {
  type: RequestType
  title: string
  message?: string
  start_date?: string
  end_date?: string
  amount_usd?: string
  installment_usd?: string
}

export interface StaffLoan {
  id: number
  user_id: number
  full_name: string | null
  request_id: number | null
  amount_usd: string
  installment_usd: string
  paid_usd: string
  remaining_usd: string
  note: string | null
  loan_date: string
  created_at: string
}

export interface LoanCut {
  loan_id: number
  amount_usd: string
}

export interface Payslip {
  id: number
  user_id: number
  full_name: string | null
  month: string
  status: 'draft' | 'paid'
  base_salary_usd: string
  work_days: number
  absent_days: string
  absence_cut_usd: string
  loan_cut_usd: string
  bonus_usd: string
  other_cut_usd: string
  net_usd: string
  note: string | null
  loan_cuts: LoanCut[]
  created_at: string
  paid_at: string | null
}

export interface MyWork {
  monthly_salary_usd: string
  owed_usd: string
  requests: StaffRequest[]
  loans: StaffLoan[]
  payslips: Payslip[]
}

export interface Employee {
  user_id: number
  full_name: string
  username: string
  role_name: string | null
  monthly_salary_usd: string
  owed_usd: string
  pending_requests: number
}

export interface PayslipSuggestion {
  base_salary_usd: string
  work_days: number
  absent_days: string
  paid_leave_days: number
  unpaid_leave_days: number
  no_show_days: number
  days_checked_in: number
  loan_cuts: LoanCut[]
}

export interface PayrollRow {
  user_id: number
  full_name: string
  role_name: string | null
  monthly_salary_usd: string
  payslip: Payslip | null
  suggestion: PayslipSuggestion | null
}

export interface Payroll {
  month: string
  loans: StaffLoan[]
  rows: PayrollRow[]
}

export interface PayslipInput {
  user_id: number
  month: string
  work_days: number
  absent_days: string
  bonus_usd: string
  other_cut_usd: string
  note?: string
  loan_cuts: LoanCut[]
}

export interface ApproveInput {
  admin_note?: string
  leave_paid?: boolean
  amount_usd?: string
  installment_usd?: string
}
