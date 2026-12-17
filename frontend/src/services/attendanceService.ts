import api from './api'
import type { AttendanceList, AttendanceQr, AttendanceRecord, AttendanceTicket, MyAttendance } from '../types/attendance'
import { dateLocale, translate } from '../i18n'

export const attendanceService = {
  qr: async (): Promise<AttendanceQr> => (await api.get<AttendanceQr>('/attendance/qr')).data,
  /** Claim a scanned QR code (first phone wins). Returns a ticket for one check-in or check-out. */
  claim: async (token: string): Promise<AttendanceTicket> =>
    (await api.post<AttendanceTicket>('/attendance/claim', { token })).data,
  me: async (): Promise<MyAttendance> => (await api.get<MyAttendance>('/attendance/me')).data,
  checkIn: async (ticket: string): Promise<AttendanceRecord> =>
    (await api.post<AttendanceRecord>('/attendance/check-in', { token: ticket })).data,
  checkOut: async (ticket: string): Promise<AttendanceRecord> =>
    (await api.post<AttendanceRecord>('/attendance/check-out', { token: ticket })).data,
  list: async (start: string, end: string, userId?: number): Promise<AttendanceList> =>
    (await api.get<AttendanceList>('/attendance/', { params: { start, end, user_id: userId } })).data,
}

/** The link inside the QR code: this app's /attend page, at an address phones can reach. */
export function attendLink(qr: AttendanceQr): string {
  const { protocol, hostname, port, origin } = window.location
  const local = hostname === 'localhost' || hostname === '127.0.0.1'
  const base = local && qr.lan_ip ? `${protocol}//${qr.lan_ip}${port ? `:${port}` : ''}` : origin
  return `${base}/attend?t=${encodeURIComponent(qr.token)}`
}

// Each QR code can be claimed only once, so remember this phone's ticket (survives a page
// reload) and share one request between React's double-run effects.
const claims = new Map<string, Promise<AttendanceTicket>>()

export function claimCode(token: string): Promise<AttendanceTicket> {
  const key = `attend-ticket:${token}`
  const saved = sessionStorage.getItem(key)
  if (saved) {
    const ticket = JSON.parse(saved) as AttendanceTicket
    if (new Date(ticket.expires_at).getTime() > Date.now()) return Promise.resolve(ticket)
  }
  let pending = claims.get(token)
  if (!pending) {
    pending = attendanceService.claim(token).then((ticket) => {
      sessionStorage.setItem(key, JSON.stringify(ticket))
      return ticket
    })
    pending.catch(() => claims.delete(token))
    claims.set(token, pending)
  }
  return pending
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
}

export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes == null) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? translate('{h}h {m}m', { h, m: String(m).padStart(2, '0') }) : translate('{m}m', { m })
}
