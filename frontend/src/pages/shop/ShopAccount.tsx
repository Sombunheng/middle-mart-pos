import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Phone, Send } from 'lucide-react'

import { apiError } from '../../services/customerService'
import { shopService } from '../../services/shopService'
import { useShopCustomer } from '../../stores/shop'
import { useShopContext } from './shopContext'

const INPUT = 'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500'

// Only follow links inside the shop
function safeNext(next: string | null): string {
  return next && next.startsWith('/shop') ? next : '/shop'
}

/**
 * Sign-in page. Customers can't create accounts here: the shop creates them
 * (Customers page) after the customer asks on Telegram.
 */
export default function ShopAccount() {
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const customer = useShopCustomer((s) => s.customer)
  const signIn = useShopCustomer((s) => s.signIn)
  const navigate = useNavigate()
  const { info } = useShopContext()

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (customer) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      signIn(await shopService.login(phone, password))
      navigate(next, { replace: true })
    } catch (err) {
      setError(apiError(err, 'Something went wrong. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const phoneHref = info?.phone ? `tel:${info.phone.replace(/\s/g, '')}` : null

  return (
    <div className="mx-auto max-w-sm py-6">
      <div className="mb-5 text-center">
        <h1 className="text-xl font-bold text-slate-900">សូមស្វាគមន៍ · Welcome</h1>
        <p className="mt-1 text-sm text-slate-500">Sign in with your phone number to see our products and order online.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">លេខទូរស័ព្ទ · Phone number</span>
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="012 345 678"
              className={INPUT}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">ពាក្យសម្ងាត់ · Password</span>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT}
            />
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Please wait…' : 'ចូល · Sign in'}
          </button>
        </form>
      </div>

      {/* No self sign-up: customers ask the shop for an account */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-center">
        <p className="font-semibold text-slate-800">មិនទាន់មានគណនី? · No account yet?</p>
        <p className="mt-1 text-sm text-slate-500">
          Message us and we will create one for you. Also contact us if you forgot your password.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          {info?.telegram_url && (
            <a
              href={info.telegram_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-xl bg-[#229ED9] py-2.5 text-sm font-semibold text-white hover:opacity-90"
            >
              <Send size={16} /> Message us on Telegram
            </a>
          )}
          {phoneHref && (
            <a
              href={phoneHref}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Phone size={16} /> Call {info?.phone}
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
