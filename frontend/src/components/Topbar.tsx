
import { useAuth } from '../contexts/AuthContext'
import { useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'

import LanguageSwitch from './LanguageSwitch'
import { useT } from '../i18n'

// Title and subtitle shown for each page
const PAGE_TITLES: Record<string, [string, string]> = {
  '/': ['Dashboard', "Welcome back! Here's what's happening today."],
  '/pos': ['POS / Checkout', 'Scan or tap products to sell'],
  '/products': ['Products', 'Products, prices and photos'],
  '/categories': ['Categories', 'Group your products'],
  '/units': ['Units', 'Selling units like can, pack and carton'],
  '/product-units': ['Product Units', 'Units, barcodes and prices for each product'],
  '/price-list': ['Price List', 'Selling prices for every unit'],
  '/inventory': ['Inventory', 'Stock levels'],
  '/purchases': ['Purchases', 'Stock bought from suppliers'],
  '/suppliers': ['Suppliers', 'Who you buy from'],
  '/customers': ['Customers', 'Customer list'],
  '/customer-ledger': ['Customer Ledger', 'Customer debts and payments'],
  '/sales': ['Sales History', 'Past invoices'],
  '/online-orders': ['Online Orders', 'Orders from the online shop'],
  '/shifts': ['Shifts', 'Cash drawer shifts'],
  '/payments': ['Payments', 'Money received'],
  '/attendance': ['Attendance', 'Staff check in and check out'],
  '/my-work': ['My Work', 'Your attendance, requests and pay'],
  '/staff': ['Staff & Payroll', 'Staff requests and monthly pay'],
  '/reports': ['Reports', 'Sales and stock reports'],
  '/users': ['Users & Roles', 'Staff accounts and permissions'],
  '/settings': ['Settings', 'Shop settings'],
}

interface TopbarProps {
  onMenuClick: () => void
}

export default function Topbar({ onMenuClick }: TopbarProps) {
  // Hooks must be inside the component
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const t = useT()
  const [title, subtitle] = PAGE_TITLES[pathname] ?? ['Middle Mart', '']

  // Logout handler
  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 sm:h-20 justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">

      {/* Left side */}
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <button
          onClick={onMenuClick}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold text-slate-800">
            {t(title)}
          </h2>
          {subtitle && (
            <p className="hidden truncate text-xs text-slate-400 sm:block">
              {t(subtitle)}
            </p>
          )}
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">

        <LanguageSwitch />

        {/* User Profile */}
        <div className="flex items-center gap-2 rounded-lg p-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-600">
            {user?.full_name?.charAt(0)?.toUpperCase() || 'A'}
          </div>

          <div className="hidden text-left sm:block">
            <p className="text-sm font-semibold text-slate-700">
              {user?.full_name || user?.username || 'Admin'}
            </p>

            <p className="text-xs text-slate-400">
              {user?.username || t('Administrator')}
            </p>
          </div>
        </div>

        {/* Logout */}
        <button
          onClick={handleLogout}
          title={t('Logout')}
          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <LogOut size={19} />
        </button>

      </div>
    </header>
  )
}
