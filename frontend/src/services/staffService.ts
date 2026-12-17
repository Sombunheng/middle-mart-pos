import api from './api'
import type {
  ApproveInput,
  Employee,
  MyWork,
  NewRequest,
  Payroll,
  Payslip,
  PayslipInput,
  RequestStatus,
  RequestType,
  StaffLoan,
  StaffRequest,
} from '../types/staff'
import { dateLocale } from '../i18n'

export const staffService = {
  // Every employee
  me: async (): Promise<MyWork> => (await api.get<MyWork>('/staff/me')).data,
  sendRequest: async (data: NewRequest): Promise<StaffRequest> =>
    (await api.post<StaffRequest>('/staff/requests', data)).data,
  cancelRequest: async (id: number): Promise<StaffRequest> =>
    (await api.post<StaffRequest>(`/staff/requests/${id}/cancel`)).data,

  // Admin (permission "staff.manage")
  counts: async (): Promise<{ pending: number }> => (await api.get('/staff/requests/counts')).data,
  requests: async (status: RequestStatus | 'all'): Promise<StaffRequest[]> =>
    (await api.get<StaffRequest[]>('/staff/requests', { params: { status } })).data,
  approve: async (id: number, data: ApproveInput): Promise<StaffRequest> =>
    (await api.post<StaffRequest>(`/staff/requests/${id}/approve`, data)).data,
  reject: async (id: number, admin_note?: string): Promise<StaffRequest> =>
    (await api.post<StaffRequest>(`/staff/requests/${id}/reject`, { admin_note })).data,

  employees: async (): Promise<Employee[]> => (await api.get<Employee[]>('/staff/employees')).data,
  setSalary: async (userId: number, monthly_salary_usd: string) =>
    (await api.put(`/staff/employees/${userId}/salary`, { monthly_salary_usd })).data,
  loans: async (userId?: number): Promise<StaffLoan[]> =>
    (await api.get<StaffLoan[]>('/staff/loans', { params: { user_id: userId } })).data,
  addLoan: async (data: {
    user_id: number
    amount_usd: string
    installment_usd: string
    note?: string
    loan_date?: string
  }): Promise<StaffLoan> => (await api.post<StaffLoan>('/staff/loans', data)).data,
  deleteLoan: async (id: number) => api.delete(`/staff/loans/${id}`),

  payroll: async (month: string): Promise<Payroll> =>
    (await api.get<Payroll>('/staff/payroll', { params: { month } })).data,
  savePayslip: async (data: PayslipInput): Promise<Payslip> => (await api.post<Payslip>('/staff/payslips', data)).data,
  pay: async (id: number): Promise<Payslip> => (await api.post<Payslip>(`/staff/payslips/${id}/pay`)).data,
  unpay: async (id: number): Promise<Payslip> => (await api.post<Payslip>(`/staff/payslips/${id}/unpay`)).data,
  deletePayslip: async (id: number) => api.delete(`/staff/payslips/${id}`),
}

export const REQUEST_LABELS: Record<RequestType, string> = {
  leave: 'Day off',
  advance: 'Borrow money',
  problem: 'Problem / other',
}

export const STATUS_STYLES: Record<RequestStatus, { label: string; className: string }> = {
  pending: { label: 'Waiting', className: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', className: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', className: 'bg-red-50 text-red-700' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-500' },
}

/** "2026-12-05" → "5 Dec 2026" (dates without a time, read as local days) */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "2026-12-01" or "2026-12" → "December 2026" */
export function formatMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })
}

export function thisMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function today(): string {
  const d = new Date()
  return `${thisMonth()}-${String(d.getDate()).padStart(2, '0')}`
}
