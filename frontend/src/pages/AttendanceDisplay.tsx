import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Lock, Maximize } from 'lucide-react'

import AttendanceQr from '../components/attendance/AttendanceQr'
import { useAuth } from '../contexts/AuthContext'
import { useShop, useShopSettings } from '../stores/shopSettings'

// Full-screen attendance QR code for a screen or tablet in the shop.
export default function AttendanceDisplay() {
  const { can } = useAuth()
  const shop = useShop()
  const loadShop = useShopSettings((s) => s.load)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    loadShop()
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [loadShop])

  if (!can('attendance.display')) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
          <Lock size={40} className="mx-auto text-slate-300" />
          <p className="mt-3 font-semibold text-slate-700">No access</p>
          <p className="mt-1 text-sm text-slate-500">You don’t have permission to show the attendance QR code.</p>
          <Link to="/attendance" className="mt-4 inline-block text-sm font-semibold text-blue-600">
            Back
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="flex items-center justify-between p-4 text-sm">
        <Link to="/attendance" className="flex items-center gap-1.5 text-slate-400 hover:text-slate-700">
          <ArrowLeft size={16} /> Back
        </Link>
        <button
          onClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}
          className="flex items-center gap-1.5 text-slate-400 hover:text-slate-700"
        >
          <Maximize size={16} /> Full screen
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-500">{shop.name_en}</p>
          <h1 className="mt-1 text-4xl font-bold text-slate-900">Staff check in / check out</h1>
          <p className="mt-2 text-slate-500">Scan with your phone camera, then log in</p>
        </div>

        <AttendanceQr size={Math.min(380, window.innerWidth - 80)} />

        <div>
          <p className="text-5xl font-bold text-slate-800 tabular-nums">
            {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
          <p className="mt-1 text-slate-500">
            {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
      </div>
    </div>
  )
}
