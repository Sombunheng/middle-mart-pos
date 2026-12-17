import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Maximize2, QrCode, RefreshCw } from 'lucide-react'

import AttendanceQr from '../components/attendance/AttendanceQr'
import { useAuth } from '../contexts/AuthContext'
import { apiError } from '../services/customerService'
import { attendanceService, formatDay, formatMinutes, formatTime } from '../services/attendanceService'
import type { AttendanceList, AttendanceRecord, MyAttendance } from '../types/attendance'
import { downloadCsv } from '../utils/csv'
import { translate, useT } from '../i18n'

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDate(d)
}

const PRESETS = [
  { label: 'Today', start: () => daysAgo(0) },
  { label: '7 days', start: () => daysAgo(6) },
  { label: '30 days', start: () => daysAgo(29) },
]

export default function Attendance() {
  const t = useT()
  const { can } = useAuth()
  const canView = can('attendance.view')
  const canDisplay = can('attendance.display')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Attendance')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('Staff check in and out by scanning the shop’s QR code with their phone.')}</p>
      </div>

      <div className={`grid gap-6 ${canDisplay ? 'xl:grid-cols-[20rem_1fr]' : ''}`}>
        {canDisplay && <QrPanel />}
        {canView ? <AllStaff /> : <MyRecords />}
      </div>
    </div>
  )
}

function QrPanel() {
  const t = useT()
  return (
    <div className="h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-bold text-slate-800">
        <QrCode size={18} /> {t('Check-in QR code')}
      </h2>
      <p className="mt-1 text-xs text-slate-400">{t('Changes every minute, so a photo of it can’t be used later.')}</p>
      <div className="mt-4 flex justify-center">
        <AttendanceQr size={200} showLink />
      </div>
      <Link
        to="/attendance/display"
        className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Maximize2 size={16} /> {t('Show on shop screen')}
      </Link>
      <p className="mt-3 text-xs text-slate-500">
        {t('Phones must be on the same Wi-Fi as this computer.')}
      </p>
    </div>
  )
}

// ---------------- Managers: everyone ----------------

function AllStaff() {
  const t = useT()
  const [start, setStart] = useState(() => daysAgo(6))
  const [end, setEnd] = useState(() => daysAgo(0))
  const [userId, setUserId] = useState<number | ''>('')
  const [data, setData] = useState<AttendanceList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await attendanceService.list(start, end, userId === '' ? undefined : userId))
    } catch (err) {
      setError(apiError(err, translate('Could not load attendance.')))
    } finally {
      setLoading(false)
    }
  }, [start, end, userId])

  useEffect(() => {
    load()
    // Keep "at work now" fresh while the page is open
    const id = window.setInterval(load, 60_000)
    return () => window.clearInterval(id)
  }, [load])

  // Staff list for the filter: everyone seen in this period plus whoever is at work
  const people = new Map<number, string>()
  for (const t of data?.totals ?? []) people.set(t.user_id, t.full_name)
  for (const r of data?.here_now ?? []) people.set(r.user_id, r.full_name ?? '')

  const exportCsv = () => {
    if (!data) return
    downloadCsv(
      `attendance_${start}_${end}.csv`,
      ['Name', 'Role', 'Date', 'Check in', 'Check out', 'Hours', 'Check-in device IP'],
      data.records.map((r) => [
        r.full_name,
        r.role_name,
        isoDate(new Date(r.check_in_at)),
        formatTime(r.check_in_at),
        r.check_out_at ? formatTime(r.check_out_at) : r.missing_check_out ? 'no check-out' : 'at work',
        r.minutes != null ? (r.minutes / 60).toFixed(2) : '',
        r.check_in_ip,
      ])
    )
  }

  const input = 'rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500'

  return (
    <div className="min-w-0 space-y-6">
      {/* At work now */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-slate-800">{t('At work now')}</h2>
        {data && data.here_now.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">{t('Nobody is checked in.')}</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {data?.here_now.map((r) => (
              <span key={r.id} className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {r.full_name}
                <span className="text-xs text-emerald-600">{t('since {time}', { time: formatTime(r.check_in_at) })}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
          {PRESETS.map((p) => {
            const active = start === p.start() && end === daysAgo(0)
            return (
              <button
                key={p.label}
                onClick={() => {
                  setStart(p.start())
                  setEnd(daysAgo(0))
                }}
                className={`rounded-md px-3 py-1.5 font-medium ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                {t(p.label)}
              </button>
            )
          })}
        </div>
        <label className="text-xs text-slate-500">
          {t('From')}
          <input type="date" value={start} max={end} onChange={(e) => e.target.value && setStart(e.target.value)} className={`${input} mt-1 block`} />
        </label>
        <label className="text-xs text-slate-500">
          {t('To')}
          <input type="date" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} className={`${input} mt-1 block`} />
        </label>
        <label className="text-xs text-slate-500">
          {t('Staff')}
          <select value={userId} onChange={(e) => setUserId(e.target.value ? Number(e.target.value) : '')} className={`${input} mt-1 block`}>
            <option value="">{t('Everyone')}</option>
            {[...people.entries()].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex gap-2">
          <button onClick={load} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50" title="Refresh" aria-label="Refresh">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={exportCsv}
            disabled={!data?.records.length}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={16} /> {t('CSV')}
          </button>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      {/* Totals */}
      {data && data.totals.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                <th className="px-5 py-3">{t('Staff')}</th>
                <th className="px-5 py-3 text-right">{t('Days')}</th>
                <th className="px-5 py-3 text-right">{t('Hours worked')}</th>
                <th className="px-5 py-3 text-right">{t('No check-out')}</th>
              </tr>
            </thead>
            <tbody>
              {data.totals.map((t) => (
                <tr key={t.user_id} className="border-b border-slate-50">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-800">{t.full_name}</p>
                    <p className="text-xs text-slate-400 capitalize">{t.role_name}</p>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{t.days}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatMinutes(t.minutes)}</td>
                  <td className={`px-5 py-3 text-right tabular-nums ${t.missing_check_outs ? 'text-amber-700' : 'text-slate-400'}`}>
                    {t.missing_check_outs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <RecordsTable records={data?.records ?? []} loading={loading && !data} showName />
    </div>
  )
}

// ---------------- Everyone else: own records ----------------

function MyRecords() {
  const t = useT()
  const [me, setMe] = useState<MyAttendance | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    attendanceService
      .me()
      .then(setMe)
      .catch((err) => setError(apiError(err, translate('Could not load your attendance.'))))
  }, [])

  return (
    <div className="min-w-0 space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-slate-800">{t('You')}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {me?.open ? t('At work since {time}.', { time: formatTime(me.open.check_in_at) }) : me ? t('You are not checked in.') : error || t('Loading…')}
        </p>
        <p className="mt-2 text-xs text-slate-400">{t('To check in or out, scan the QR code on the shop screen with your phone.')}</p>
      </div>
      <RecordsTable records={me?.recent ?? []} loading={!me && !error} />
    </div>
  )
}

function RecordsTable({ records, loading, showName = false }: { records: AttendanceRecord[]; loading: boolean; showName?: boolean }) {
  const t = useT()
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
            {showName && <th className="px-5 py-3">{t('Staff')}</th>}
            <th className="px-5 py-3">{t('Day')}</th>
            <th className="px-5 py-3">{t('Check in')}</th>
            <th className="px-5 py-3">{t('Check out')}</th>
            <th className="px-5 py-3 text-right">{t('Worked')}</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={5} className="py-12 text-center text-slate-400">
                {t('Loading…')}
              </td>
            </tr>
          ) : records.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-12 text-center text-slate-400">
                {t('No check-ins yet.')}
              </td>
            </tr>
          ) : (
            records.map((r) => (
              <tr key={r.id} className="border-b border-slate-50">
                {showName && <td className="px-5 py-3 font-semibold text-slate-800">{r.full_name}</td>}
                <td className="px-5 py-3 text-slate-600">{formatDay(r.check_in_at)}</td>
                <td className="px-5 py-3 tabular-nums" title={r.check_in_ip ? t('Phone address {ip}', { ip: r.check_in_ip }) : undefined}>
                  {formatTime(r.check_in_at)}
                </td>
                <td className="px-5 py-3 tabular-nums">
                  {r.check_out_at ? (
                    formatTime(r.check_out_at)
                  ) : r.missing_check_out ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">{t('no check-out')}</span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{t('at work')}</span>
                  )}
                </td>
                <td className="px-5 py-3 text-right tabular-nums">{formatMinutes(r.minutes)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
