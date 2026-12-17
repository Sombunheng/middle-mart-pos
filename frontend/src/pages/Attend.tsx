import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, LogIn, LogOut, QrCode, Store } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { apiError } from '../services/customerService'
import { attendanceService, claimCode, formatDay, formatMinutes, formatTime } from '../services/attendanceService'
import type { AttendanceRecord, MyAttendance } from '../types/attendance'
import { translate, useT } from '../i18n'
import LanguageSwitch from '../components/LanguageSwitch'

// Phone page opened by scanning the shop's attendance QR code: /attend?t=<code>
export default function Attend() {
  const t = useT()
  const { user, loading } = useAuth()
  const [params] = useSearchParams()
  const token = params.get('t') ?? ''
  // Claim the code right away, so the shop screen shows a new one and nobody
  // else can use this one (e.g. from a photo).
  const [ticket, setTicket] = useState('')
  const [claimError, setClaimError] = useState('')

  useEffect(() => {
    if (!token) return
    let stopped = false
    claimCode(token)
      .then((t) => !stopped && setTicket(t.ticket))
      .catch((err) => !stopped && setClaimError(apiError(err, translate('Could not read the QR code.'))))
    return () => {
      stopped = true
    }
  }, [token])

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2 text-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Store size={20} />
          </div>
          <span className="text-lg font-bold">Middle Mart</span>
        </div>
        <div className="-mt-3 mb-4 flex justify-center">
          <LanguageSwitch />
        </div>

        {token && claimError ? (
          <Card>
            <div className="py-4 text-center">
              <AlertTriangle size={40} className="mx-auto text-amber-500" />
              <p className="mt-3 font-semibold text-slate-700">{t('Scan again')}</p>
              <p className="mt-1 text-sm text-slate-500">{claimError}</p>
            </div>
          </Card>
        ) : loading || (token && !ticket) ? (
          <Card>
            <p className="py-6 text-center text-sm text-slate-400">{t('Loading…')}</p>
          </Card>
        ) : !token ? (
          <Card>
            <div className="py-4 text-center">
              <QrCode size={40} className="mx-auto text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">{t('Scan the QR code')}</p>
              <p className="mt-1 text-sm text-slate-500">
                {t('To check in or out, scan the attendance QR code on the shop screen with your phone camera.')}
              </p>
            </div>
          </Card>
        ) : !user ? (
          <LoginCard />
        ) : (
          <CheckCard ticket={ticket} />
        )}
      </div>
    </div>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">{children}</div>
}

function LoginCard() {
  const t = useT()
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(apiError(err, translate('Could not log in.')))
      setBusy(false)
    }
  }

  const input =
    'w-full rounded-lg border border-slate-200 px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <Card>
      <h1 className="text-lg font-bold text-slate-900">{t('Log in to check in or out')}</h1>
      <p className="mt-1 text-sm text-slate-500">{t('Use your staff username and password.')}</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={t('Username')}
          autoCapitalize="none"
          autoComplete="username"
          className={input}
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          placeholder={t('Password')}
          autoComplete="current-password"
          className={input}
        />
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <button
          disabled={busy || !username.trim() || !password}
          className="w-full rounded-lg bg-blue-600 py-3 text-base font-semibold text-white disabled:opacity-60"
        >
          {busy ? t('Logging in…') : t('Log in')}
        </button>
      </form>
    </Card>
  )
}

function CheckCard({ ticket }: { ticket: string }) {
  const t = useT()
  const { user, logout } = useAuth()
  const [me, setMe] = useState<MyAttendance | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ action: 'in' | 'out'; record: AttendanceRecord } | null>(null)

  const load = useCallback(async () => {
    try {
      setMe(await attendanceService.me())
    } catch (err) {
      setError(apiError(err, translate('Could not load your attendance.')))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const act = async (action: 'in' | 'out') => {
    setBusy(true)
    setError('')
    try {
      const record = action === 'in' ? await attendanceService.checkIn(ticket) : await attendanceService.checkOut(ticket)
      setDone({ action, record })
      await load()
    } catch (err) {
      setError(apiError(err, translate('That did not work.')))
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <Card>
        <div className="py-2 text-center">
          <CheckCircle2 size={56} className="mx-auto text-emerald-500" />
          <p className="mt-3 text-xl font-bold text-slate-900">
            {done.action === 'in' ? t('Checked in') : t('Checked out')}
          </p>
          <p className="mt-1 text-4xl font-bold text-slate-800 tabular-nums">
            {formatTime(done.action === 'in' ? done.record.check_in_at : done.record.check_out_at!)}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {user?.full_name}
            {done.action === 'out' && ` · ${t('worked {time}', { time: formatMinutes(done.record.minutes) })}`}
          </p>
        </div>
        <Recent records={me?.recent ?? []} />
        <button onClick={logout} className="mt-4 w-full text-sm font-semibold text-slate-400">
          {t('Log out')}
        </button>
      </Card>
    )
  }

  const open = me?.open

  return (
    <Card>
      <p className="text-sm text-slate-500">{t('Hello,')}</p>
      <p className="text-xl font-bold text-slate-900">{user?.full_name}</p>

      {!me ? (
        <p className="py-6 text-center text-sm text-slate-400">{error || t('Loading…')}</p>
      ) : (
        <>
          <p className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            <Clock size={16} className="shrink-0 text-slate-400" />
            {open ? t('At work since {time}.', { time: formatTime(open.check_in_at) }) : t('You are not checked in.')}
          </p>

          {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

          <button
            onClick={() => act(open ? 'out' : 'in')}
            disabled={busy}
            className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-lg font-bold text-white disabled:opacity-60 ${
              open ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
          >
            {open ? <LogOut size={22} /> : <LogIn size={22} />}
            {busy ? t('Saving…') : open ? t('Check out') : t('Check in')}
          </button>

          <Recent records={me.recent} />
        </>
      )}

      <button onClick={logout} className="mt-4 w-full text-sm font-semibold text-slate-400">
        {t('Not {name}? Log out', { name: user?.full_name ?? '' })}
      </button>
    </Card>
  )
}

function Recent({ records }: { records: AttendanceRecord[] }) {
  const t = useT()
  if (records.length === 0) return null
  return (
    <div className="mt-6 border-t border-slate-100 pt-4">
      <p className="mb-2 text-xs font-bold tracking-wide text-slate-400 uppercase">{t('Recent')}</p>
      <ul className="space-y-1.5 text-sm">
        {records.slice(0, 5).map((r) => (
          <li key={r.id} className="flex justify-between text-slate-600">
            <span>{formatDay(r.check_in_at)}</span>
            <span className="tabular-nums">
              {formatTime(r.check_in_at)} – {r.check_out_at ? formatTime(r.check_out_at) : r.missing_check_out ? '?' : t('now')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
