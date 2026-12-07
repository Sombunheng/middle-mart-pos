export interface AttendanceRecord {
  id: number
  user_id: number
  full_name: string | null
  role_name: string | null
  check_in_at: string
  check_out_at: string | null
  minutes: number | null
  /** Checked in but never checked out */
  missing_check_out: boolean
  check_in_ip: string | null
  check_out_ip: string | null
}

export interface AttendanceTotal {
  user_id: number
  full_name: string
  role_name: string | null
  days: number
  minutes: number
  missing_check_outs: number
}

export interface AttendanceList {
  records: AttendanceRecord[]
  here_now: AttendanceRecord[]
  totals: AttendanceTotal[]
}

export interface MyAttendance {
  open: AttendanceRecord | null
  recent: AttendanceRecord[]
}

export interface AttendanceQr {
  token: string
  expires_at: string
  /** This computer's address on the shop network (for the QR link) */
  lan_ip: string | null
}

export interface AttendanceTicket {
  /** Lets this phone check in or out once */
  ticket: string
  expires_at: string
}
