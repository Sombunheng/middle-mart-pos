import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { AlertTriangle } from 'lucide-react'

import { apiError } from '../../services/customerService'
import { attendLink, attendanceService } from '../../services/attendanceService'
import type { AttendanceQr as Qr } from '../../types/attendance'
import { translate, useT } from '../../i18n'

const POLL_MS = 2000

// The shop's attendance QR code. Each code works for one scan only, and an
// unscanned code changes every minute, so the screen checks for a new one
// every couple of seconds.
export default function AttendanceQr({ size = 240, showLink = false }: { size?: number; showLink?: boolean }) {
  const t = useT()
  const [qr, setQr] = useState<Qr | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let timer: number | undefined
    let stopped = false
    const load = async () => {
      try {
        const next = await attendanceService.qr()
        if (stopped) return
        // Keep the same object while the code is unchanged, so the QR doesn't redraw
        setQr((prev) => (prev && prev.token === next.token && prev.lan_ip === next.lan_ip ? prev : next))
        setError('')
        // Ask again soon: each code works once, so it changes as soon as someone scans it
        timer = window.setTimeout(load, POLL_MS)
      } catch (err) {
        if (stopped) return
        setError(apiError(err, translate('Could not load the QR code.')))
        timer = window.setTimeout(load, 10_000)
      }
    }
    load()
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.clearInterval(tick)
    }
  }, [])

  if (error && !qr) {
    return (
      <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-red-600" style={{ minHeight: size }}>
        <AlertTriangle size={28} />
        {error}
        <span className="text-xs text-slate-400">{t('Trying again…')}</span>
      </div>
    )
  }
  if (!qr) {
    return <div className="animate-pulse rounded-xl bg-slate-100" style={{ width: size, height: size }} />
  }

  const link = attendLink(qr)
  const seconds = Math.max(0, Math.ceil((new Date(qr.expires_at).getTime() - now) / 1000))
  const onlyLocal = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(link)

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <QRCodeSVG value={link} size={size} level="M" marginSize={0} />
      </div>
      <p className="text-xs text-slate-400">{t('New code in {n}s', { n: seconds })}</p>
      {onlyLocal && (
        <p className="max-w-xs text-center text-xs text-amber-700">
          {t('This computer’s Wi-Fi address wasn’t found, so phones may not open the link. Open this page using the computer’s network address instead of “localhost”.')}
        </p>
      )}
      {showLink && <p className="max-w-xs text-center text-[11px] break-all text-slate-400">{link.split('?')[0]}</p>}
    </div>
  )
}
