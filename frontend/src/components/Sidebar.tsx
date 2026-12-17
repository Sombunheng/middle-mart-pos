
import {
    LayoutDashboard,
    ShoppingCart,
    Package,
    Tags,
    Ruler,
    Boxes,
    BadgeDollarSign,
    Warehouse,
    ShoppingBag,
    Truck,
    Users,
    BookOpen,
    Receipt,
    Clock,
    CreditCard,
    BarChart3,
    UserCog,
    Settings,
    Store,
    Globe,
    QrCode,
    Briefcase,
    ContactRound,
    X,
  } from 'lucide-react'
  import { useEffect, useState } from 'react'
  import { onlineOrderService } from '../services/onlineOrderService'
  import { staffService } from '../services/staffService'
  
  import { NavLink, useLocation } from 'react-router-dom'
  import { useAuth } from '../contexts/AuthContext'
  import { PAGE_PERMISSION } from '../config/permissions'
  import { useT } from '../i18n'
  
  interface SidebarProps {
    open: boolean
    onClose: () => void
  }
  
  const menuGroups = [
    {
      title: 'MAIN MENU',
      items: [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'POS / Checkout', path: '/pos', icon: ShoppingCart },
      ],
    },
    {
      title: 'PRODUCT MANAGEMENT',
      items: [
        { name: 'Products', path: '/products', icon: Package },
        { name: 'Categories', path: '/categories', icon: Tags },
        { name: 'Units', path: '/units', icon: Ruler },
        { name: 'Product Units', path: '/product-units', icon: Boxes },
        { name: 'Price List', path: '/price-list', icon: BadgeDollarSign },
        { name: 'Inventory', path: '/inventory', icon: Warehouse },
      ],
    },
    {
      title: 'PURCHASE MANAGEMENT',
      items: [
        { name: 'Purchases', path: '/purchases', icon: ShoppingBag },
        { name: 'Suppliers', path: '/suppliers', icon: Truck },
      ],
    },
    {
      title: 'SALES MANAGEMENT',
      items: [
        { name: 'Online Orders', path: '/online-orders', icon: Globe },
        { name: 'Customers', path: '/customers', icon: Users },
        { name: 'Customer Ledger', path: '/customer-ledger', icon: BookOpen },
        { name: 'Sales History', path: '/sales', icon: Receipt },
        { name: 'Shifts', path: '/shifts', icon: Clock },
        { name: 'Payments', path: '/payments', icon: CreditCard },
      ],
    },
    {
      title: 'SYSTEM',
      items: [
        { name: 'My Work', path: '/my-work', icon: Briefcase },
        { name: 'Attendance', path: '/attendance', icon: QrCode },
        { name: 'Staff & Payroll', path: '/staff', icon: ContactRound },
        { name: 'Reports', path: '/reports', icon: BarChart3 },
        { name: 'Users & Roles', path: '/users', icon: UserCog },
        { name: 'Settings', path: '/settings', icon: Settings },
      ],
    },
  ]
  
  export default function Sidebar({ open, onClose }: SidebarProps) {
    // New online orders, shown as a badge; checked every minute
    const [newOrders, setNewOrders] = useState(0)
    const { pathname } = useLocation()
    const { can, isAdmin } = useAuth()
    const t = useT()
    const canHandleOrders = can('online_orders.manage')
    // Staff requests waiting for an answer, for admins
    const [staffPending, setStaffPending] = useState(0)
    const canManageStaff = can('staff.manage')
    // Only show pages this user is allowed to open
    const visibleGroups = menuGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          item.path === '/users' ? isAdmin : !PAGE_PERMISSION[item.path] || can(PAGE_PERMISSION[item.path])
        ),
      }))
      .filter((group) => group.items.length > 0)
    useEffect(() => {
      if (!canHandleOrders) return
      const check = () =>
        onlineOrderService
          .counts()
          .then((c) => setNewOrders(c.pending))
          .catch(() => undefined)
      check()
      const id = window.setInterval(check, 60_000)
      return () => window.clearInterval(id)
    }, [pathname, canHandleOrders]) // also re-check when moving between pages
    useEffect(() => {
      if (!canManageStaff) return
      const check = () =>
        staffService
          .counts()
          .then((c) => setStaffPending(c.pending))
          .catch(() => undefined)
      check()
      const id = window.setInterval(check, 60_000)
      return () => window.clearInterval(id)
    }, [pathname, canManageStaff])

    return (
      <>
        {open && (
          <div
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
            onClick={onClose}
          />
        )}
  
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:translate-x-0 ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Logo */}
          <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Store size={23} />
              </div>
  
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Middle Mart
                </h1>
                <p className="text-xs text-slate-400">
                  {t('POS Management System')}
                </p>
              </div>
            </div>
  
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <X size={20} />
            </button>
          </div>
  
          {/* Navigation */}
          <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-6">
            {visibleGroups.map((group) => (
              <div key={group.title}>
                <p className="mb-3 px-3 text-[10px] font-bold tracking-widest text-slate-400">
                  {t(group.title)}
                </p>
  
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon
  
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/'}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                            isActive
                              ? 'bg-blue-50 text-blue-600'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-blue-600'
                          }`
                        }
                      >
                        <Icon size={19} strokeWidth={1.8} />
                        {t(item.name)}
                        {item.path === '/online-orders' && newOrders > 0 && (
                          <span className="ml-auto rounded-full bg-amber-500 px-2 text-xs font-bold text-white" aria-label={t('{n} new', { n: newOrders })}>
                            {newOrders}
                          </span>
                        )}
                        {item.path === '/staff' && staffPending > 0 && (
                          <span className="ml-auto rounded-full bg-red-500 px-2 text-xs font-bold text-white" aria-label={t('{n} waiting', { n: staffPending })}>
                            {staffPending}
                          </span>
                        )}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>
  
          {/* Footer */}
          <div className="border-t border-slate-100 p-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-700">
                Middle Mart POS
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {t('Version {v}', { v: '1.0.0' })}
              </p>
            </div>
          </div>
        </aside>
      </>
    )
  }
  