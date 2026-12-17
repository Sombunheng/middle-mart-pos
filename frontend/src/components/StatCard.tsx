
import type { ReactNode } from 'react'

import { useT } from '../i18n'

interface StatCardProps {
  title: string
  value: string
  change: string
  icon: ReactNode
  positive?: boolean
}

export default function StatCard({
  title,
  value,
  change,
  icon,
  positive = true,
}: StatCardProps) {
  const t = useT()
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">
          {title}
        </p>

        <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
          {icon}
        </div>
      </div>

      <h3 className="mt-4 text-2xl font-bold text-slate-900">
        {value}
      </h3>

      <p className="mt-2 text-xs">
        <span
          className={
            positive ? 'font-semibold text-emerald-600' : 'font-semibold text-red-500'
          }
        >
          {change}
        </span>

        <span className="ml-1 text-slate-400">
          {t('vs last month')}
        </span>
      </p>
    </div>
  )
}
