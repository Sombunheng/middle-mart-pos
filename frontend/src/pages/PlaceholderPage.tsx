
import { useLocation } from 'react-router-dom'

export default function PlaceholderPage() {
  const location = useLocation()

  const pageName =
    location.pathname
      .split('/')
      .filter(Boolean)
      .pop()
      ?.replace(/-/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? 'Dashboard'

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <h1 className="text-2xl font-bold text-slate-800">
        {pageName}
      </h1>

      <p className="mt-2 text-sm text-slate-500">
        This module is under development.
      </p>
    </div>
  )
}
