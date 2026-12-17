import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Lock, PackageX } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import { apiError } from '../services/customerService'
import { settingsService } from '../services/settingsService'
import { useShopSettings } from '../stores/shopSettings'
import type { ExchangeRate } from '../types/pos'
import type { ShopSettings } from '../types/settings'
import { formatKhr } from '../utils/money'
import PermissionsSection from '../components/settings/PermissionsSection'
import BackupSection from '../components/settings/BackupSection'
import { dateLocale, translate, useT } from '../i18n'

const INPUT =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500'

export default function Settings() {
  const t = useT()
  const { can, isAdmin } = useAuth()
  const canEditShop = can('settings.shop')
  const canSetRate = can('settings.exchange_rate')

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('Settings')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('Shop details, receipts, the exchange rate, staff permissions and backups')}</p>
      </div>

      {!canEditShop && (
        <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <Lock size={16} className="shrink-0 text-slate-400" />
          {t('You don’t have permission to change the shop details.')}
        </p>
      )}

      <ShopForm editable={canEditShop} />
      <ExchangeRateSection editable={canSetRate} />
      {isAdmin && <StockSection />}
      {isAdmin && <PermissionsSection />}
      {isAdmin && <BackupSection />}
    </div>
  )
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:px-6">
        <h2 className="font-bold text-slate-800">{title}</h2>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

// ---------------- Shop details + receipts ----------------

interface ShopFormValues {
  name_en: string
  name_km: string
  address: string
  phone: string
  receipt_footer: string
  big_invoice_min_usd: string
  telegram_url: string
}

function toForm(s: ShopSettings): ShopFormValues {
  return {
    name_en: s.name_en,
    name_km: s.name_km,
    address: s.address,
    phone: s.phone,
    receipt_footer: s.receipt_footer ?? '',
    big_invoice_min_usd: String(Number(s.big_invoice_min_usd)),
    telegram_url: s.telegram_url ?? '',
  }
}

function ShopForm({ editable }: { editable: boolean }) {
  const t = useT()
  const saved = useShopSettings((s) => s.settings)
  const loaded = useShopSettings((s) => s.loaded)
  const setSaved = useShopSettings((s) => s.set)

  const [form, setForm] = useState<ShopFormValues>(() => toForm(saved))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  // Fill the form once the saved settings arrive
  useEffect(() => {
    if (loaded) setForm(toForm(saved))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(saved))
  const change = (key: keyof ShopFormValues) => (e: { target: { value: string } }) => {
    setDone(false)
    setForm((f) => ({ ...f, [key]: e.target.value }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const min = Number(form.big_invoice_min_usd)
    if (!form.name_en.trim() || !form.name_km.trim()) return setError('Enter the shop name in English and Khmer.')
    if (form.big_invoice_min_usd === '' || !Number.isFinite(min) || min < 0)
      return setError(translate('The big invoice amount must be 0 or more.'))

    setSaving(true)
    setError('')
    try {
      const result = await settingsService.update({
        name_en: form.name_en,
        name_km: form.name_km,
        address: form.address,
        phone: form.phone,
        receipt_footer: form.receipt_footer || null,
        big_invoice_min_usd: min,
        telegram_url: form.telegram_url.trim() || null,
      })
      setSaved(result)
      setForm(toForm(result))
      setDone(true)
    } catch (err) {
      setError(apiError(err, translate('Could not save the settings.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Section title={t('Shop details')} subtitle={t('Printed at the top of every receipt and invoice')}>
        <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Shop name (English)')}>
              <input value={form.name_en} onChange={change('name_en')} disabled={!editable} maxLength={150} className={INPUT} />
            </Field>
            <Field label={t('Shop name (Khmer)')}>
              <input value={form.name_km} onChange={change('name_km')} disabled={!editable} maxLength={150} className={INPUT} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t('Address')}>
                <input value={form.address} onChange={change('address')} disabled={!editable} maxLength={300} className={INPUT} />
              </Field>
            </div>
            <Field label={t('Phone')}>
              <input value={form.phone} onChange={change('phone')} disabled={!editable} maxLength={100} className={INPUT} />
            </Field>
            <Field label={t('Telegram')} hint={t('@username or t.me link. Online shop customers message you here to get an account.')}>
              <input
                value={form.telegram_url}
                onChange={change('telegram_url')}
                disabled={!editable}
                maxLength={300}
                placeholder="@middlemart"
                className={INPUT}
              />
            </Field>
          </div>

          {/* Live preview of the receipt header */}
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">{t('Receipt preview')}</p>
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center font-sans text-[11px] leading-snug text-black">
              <p className="text-base font-bold">{form.name_km || '—'}</p>
              <p className="text-[10px] font-semibold">{form.name_en || '—'}</p>
              {form.address && <p>{form.address}</p>}
              {form.phone && <p>Tel: {form.phone}</p>}
              <div className="my-2 border-t border-dashed border-black" />
              <p className="text-slate-400">… items …</p>
              <div className="my-2 border-t border-dashed border-black" />
              {form.receipt_footer && <p className="whitespace-pre-line">{form.receipt_footer}</p>}
              <p>Thank you! សូមអរគុណ!</p>
            </div>
          </div>
        </div>
      </Section>

      <Section title={t('Receipts & invoices')} subtitle={t('Options for the payment screen and printouts')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('Big invoice from (USD)')}
            hint={t('Sales at or above this amount, and credit sales, print the A5 invoice by default. The cashier can still switch.')}
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.big_invoice_min_usd}
                onChange={change('big_invoice_min_usd')}
                disabled={!editable}
                className={`${INPUT} pl-7`}
              />
            </div>
          </Field>
          <Field label={t('Extra footer text')} hint={t('Optional. Printed above “Thank you”, e.g. return policy or bank account.')}>
            <textarea
              value={form.receipt_footer}
              onChange={change('receipt_footer')}
              disabled={!editable}
              rows={3}
              maxLength={500}
              placeholder={t('e.g. Goods sold are not returnable.')}
              className={INPUT}
            />
          </Field>
        </div>
      </Section>

      {editable && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {done && !dirty && (
            <p className="flex items-center gap-1 text-sm text-emerald-700">
              <Check size={16} /> {t('Saved')}
            </p>
          )}
          {dirty && (
            <button
              type="button"
              onClick={() => {
                setForm(toForm(saved))
                setError('')
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              {t('Undo changes')}
            </button>
          )}
          <button
            type="submit"
            disabled={!dirty || saving}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? t('Saving…') : t('Save settings')}
          </button>
        </div>
      )}
    </form>
  )
}

// ---------------- Exchange rate ----------------

function ExchangeRateSection({ editable }: { editable: boolean }) {
  const t = useT()
  const [rates, setRates] = useState<ExchangeRate[] | null>(null)
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    settingsService
      .getRates()
      .then(setRates)
      .catch((err) => setError(apiError(err, translate('Could not load exchange rates.'))))
  }, [])

  const current = rates?.[0]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const b = Number(buy)
    const s = Number(sell)
    if (!(b > 0) || !(s > 0)) return setError('Enter both rates as riel per $1.')
    setSaving(true)
    setError('')
    try {
      const rate = await settingsService.addRate(b, s)
      setRates((r) => [rate, ...(r ?? [])])
      setBuy('')
      setSell('')
      setDone(true)
    } catch (err) {
      setError(apiError(err, translate('Could not save the rate.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section
      title={t('Exchange rate')}
      subtitle={t('Riel per $1. New sales use the newest rate; past sales keep the rate they were made with.')}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">{t('Buy rate')}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {current?.usd_buy_rate ? formatKhr(current.usd_buy_rate) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400">{t('For riel the customer pays')}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">{t('Sell rate')}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {current?.usd_sell_rate ? formatKhr(current.usd_sell_rate) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400">{t('For change given in riel')}</p>
            </div>
          </div>
          {current && (
            <p className="mt-2 text-xs text-slate-400">{t('Since {time}', { time: new Date(current.effective_at).toLocaleString(dateLocale()) })}</p>
          )}

          {editable && (
            <form onSubmit={submit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('New buy rate')}>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={buy}
                    onChange={(e) => {
                      setDone(false)
                      setBuy(e.target.value)
                    }}
                    placeholder={current?.usd_buy_rate ? String(Number(current.usd_buy_rate)) : '4100'}
                    className={INPUT}
                  />
                </Field>
                <Field label={t('New sell rate')}>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={sell}
                    onChange={(e) => {
                      setDone(false)
                      setSell(e.target.value)
                    }}
                    placeholder={current?.usd_sell_rate ? String(Number(current.usd_sell_rate)) : '4000'}
                    className={INPUT}
                  />
                </Field>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || !buy || !sell}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? t('Saving…') : t('Set new rate')}
                </button>
                {done && (
                  <span className="flex items-center gap-1 text-sm text-emerald-700">
                    <Check size={16} /> {t('Rate updated')}
                  </span>
                )}
              </div>
            </form>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">{t('History')}</p>
          {!rates ? (
            <div className="h-40 animate-pulse rounded-lg bg-slate-50" />
          ) : rates.length === 0 ? (
            <p className="text-sm text-slate-400">{t('No rate set yet.')}</p>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-100">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t('From')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Buy')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Sell')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rates.map((r, i) => (
                    <tr key={r.id} className="border-t border-slate-50">
                      <td className="px-3 py-1.5 text-slate-600">
                        {new Date(r.effective_at).toLocaleString(dateLocale(), {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {i === 0 && (
                          <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{t('current')}</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-800">{r.usd_buy_rate ? formatKhr(r.usd_buy_rate) : '—'}</td>
                      <td className="px-3 py-1.5 text-right text-slate-800">{r.usd_sell_rate ? formatKhr(r.usd_sell_rate) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

// ---------------- Selling out-of-stock items (admins only) ----------------

function StockSection() {
  const t = useT()
  const allow = useShopSettings((s) => s.settings.allow_negative_stock)
  const loaded = useShopSettings((s) => s.loaded)
  const setSaved = useShopSettings((s) => s.set)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const toggle = async () => {
    setSaving(true)
    setError('')
    try {
      setSaved(await settingsService.setAllowNegativeStock(!allow))
    } catch (err) {
      setError(apiError(err, t('Could not save the settings.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section title={t('Out-of-stock items')} subtitle={t('Admins only')}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <PackageX size={22} className={`mt-0.5 shrink-0 ${allow ? 'text-amber-600' : 'text-slate-400'}`} />
          <div>
            <p className="font-medium text-slate-800">{t('Allow selling when out of stock')}</p>
            <p className="mt-1 text-sm text-slate-500">
              {allow
                ? t('ON: the POS and online shop can sell items even when stock is 0. Stock can go below zero, so fix it later with a purchase or a stock count.')
                : t('OFF: items with no stock can’t be sold. The POS blocks the sale until stock is added.')}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={allow}
          aria-label={t('Allow selling when out of stock')}
          onClick={toggle}
          disabled={saving || !loaded}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
            allow ? 'bg-amber-500' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${allow ? 'translate-x-6' : 'translate-x-1'}`}
          />
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </Section>
  )
}
