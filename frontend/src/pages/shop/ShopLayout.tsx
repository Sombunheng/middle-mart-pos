import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Phone, Receipt, ShoppingBag, Store } from 'lucide-react'

import { shopService } from '../../services/shopService'
import { useShopCart, useShopCustomer } from '../../stores/shop'
import type { ShopInfo, ShopProduct } from '../../types/shop'
import type { ShopContext } from './shopContext'


export default function ShopLayout() {
  const [info, setInfo] = useState<ShopInfo | null>(null)
  const [catalog, setCatalog] = useState<ShopProduct[] | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const customer = useShopCustomer((s) => s.customer)
  const signOut = useShopCustomer((s) => s.signOut)
  const updateCustomer = useShopCustomer((s) => s.update)
  const cartCount = useShopCart((s) => s.lines.reduce((n, l) => n + l.qty, 0))
  const clearCart = useShopCart((s) => s.clear)
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const onAccountPage = pathname === '/shop/account'
  // Set by the sign-out button: the next person to sign in shouldn't be sent
  // back to the page the last customer was on
  const signingOut = useRef(false)
  if (customer) signingOut.current = false

  const reloadCatalog = useCallback(async () => {
    try {
      setCatalog(await shopService.catalog())
      setCatalogError('')
    } catch (err) {
      if ((err as { response?: { status?: number } })?.response?.status === 401) signOut()
      else setCatalogError('Could not load the products. Check your internet and try again.')
    }
  }, [signOut])

  useEffect(() => {
    shopService.info().then(setInfo).catch(() => undefined)
  }, [])

  // Products are only for signed-in customers
  const customerId = customer?.id
  useEffect(() => {
    if (customerId) reloadCatalog()
  }, [customerId, reloadCatalog])

  // Check the saved sign-in is still valid
  useEffect(() => {
    if (!customer) return
    shopService
      .me()
      .then(updateCustomer)
      .catch((err) => {
        if (err?.response?.status === 401) signOut()
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    document.title = info ? `${info.name_en} · Order online` : 'Order online'
  }, [info])

  // Everything except the sign-in page needs a signed-in customer
  if (!customer && !onAccountPage) {
    const to = signingOut.current ? '/shop/account' : `/shop/account?next=${encodeURIComponent(pathname + search)}`
    return <Navigate to={to} replace />
  }

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${
      isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
    }`

  return (
    <div className="min-h-screen bg-slate-50 pb-24 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/shop" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Store size={22} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold leading-tight text-slate-900">{info?.name_km ?? ' '}</span>
              <span className="block truncate text-xs font-semibold text-slate-500">{info?.name_en ?? ' '}</span>
            </span>
          </Link>

          {/* Menu and cart only once signed in */}
          {customer && (
            <>
              <nav className="ml-auto hidden items-center gap-1 sm:flex">
                <NavLink to="/shop" end className={navClass}>
                  <Store size={17} /> Shop
                </NavLink>
                <NavLink to="/shop/orders" className={navClass}>
                  <Receipt size={17} /> My orders
                </NavLink>
              </nav>

              <div className="ml-auto flex items-center gap-2 sm:ml-2">
                <div className="flex items-center gap-1">
                  <span className="hidden max-w-[10rem] truncate text-sm text-slate-600 md:inline">{customer.name}</span>
                  <button
                    onClick={() => {
                      signingOut.current = true
                      signOut()
                      clearCart()
                      setCatalog(null)
                      navigate('/shop/account', { replace: true })
                    }}
                    title="Sign out"
                    aria-label="Sign out"
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
                <Link
                  to="/shop/cart"
                  className="relative flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  aria-label={`Cart, ${cartCount} items`}
                >
                  <ShoppingBag size={18} />
                  <span className="hidden sm:inline">Cart</span>
                  {cartCount > 0 && (
                    <span className="rounded-full bg-white px-1.5 text-xs font-bold text-blue-700">{cartCount}</span>
                  )}
                </Link>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        <Outlet context={{ info, catalog, catalogError, reloadCatalog } satisfies ShopContext} />
      </main>

      {info && (
        <footer className="mx-auto max-w-6xl px-4 pb-6 text-center text-xs text-slate-400">
          {info.address}
          {info.phone && (
            <a href={`tel:${info.phone.replace(/\s/g, '')}`} className="ml-2 inline-flex items-center gap-1 text-slate-500">
              <Phone size={12} /> {info.phone}
            </a>
          )}
        </footer>
      )}

      {/* Bottom bar on phones */}
      {customer && (
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white sm:hidden">
        {[
          { to: '/shop', label: 'Shop', icon: Store, end: true },
          { to: '/shop/orders', label: 'My orders', icon: Receipt, end: false },
          { to: '/shop/cart', label: `Cart${cartCount ? ` (${cartCount})` : ''}`, icon: ShoppingBag, end: false },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2.5 text-xs font-semibold ${isActive ? 'text-blue-700' : 'text-slate-500'}`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
      )}
    </div>
  )
}
