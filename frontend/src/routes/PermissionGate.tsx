import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { useT } from '../i18n'
import { PAGE_PERMISSION, permissionForPath } from '../config/permissions'

// Shows the page only if the user has the permission it needs.
export default function PermissionGate() {
  const { can } = useAuth()
  const t = useT()
  const { pathname } = useLocation()
  const needed = permissionForPath(pathname)

  if (!needed || can(needed)) return <Outlet />

  // No dashboard access: open the first page they can use instead
  if (pathname === '/') {
    const first = Object.entries(PAGE_PERMISSION).find(([path, key]) => path !== '/' && can(key))
    return <Navigate to={first ? first[0] : '/settings'} replace />
  }

  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
      <Lock size={40} className="mx-auto text-slate-300" />
      <p className="mt-3 font-semibold text-slate-700">{t('No access')}</p>
      <p className="mt-1 text-sm text-slate-500">{t('You don’t have permission to open this page. Ask an admin.')}</p>
    </div>
  )
}
