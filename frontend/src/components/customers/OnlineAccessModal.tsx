import { useState, type FormEvent } from 'react'
import { Check, Copy, Globe, KeyRound, RefreshCw, X } from 'lucide-react'

import { apiError, customerService } from '../../services/customerService'
import type { Customer } from '../../types/customer'
import { translate, useT } from '../../i18n'

interface Props {
  customer: Customer
  onChanged: (customer: Customer) => void
  onClose: () => void
}

// Easy to read out or type on a phone: no 0/O, 1/l/I
function randomPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint32Array(8))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

/**
 * Give a customer an online shop login (or reset / remove it).
 * Customers can't sign up themselves; they ask the shop, e.g. on Telegram.
 */
export default function OnlineAccessModal({ customer, onChanged, onClose }: Props) {
  const t = useT()
  const hasAccount = !!customer.has_online_account
  // Whether the account existed when this popup opened (for the success message)
  const [hadAccount] = useState(hasAccount)
  const [password, setPassword] = useState(() => randomPassword())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState<string | null>(null) // message to send the customer
  const [copied, setCopied] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const shopUrl = `${window.location.origin}/shop`

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 6) return setError('The password needs at least 6 characters.')
    setSaving(true)
    setError('')
    try {
      const updated = await customerService.setOnlinePassword(customer.id, password)
      onChanged(updated)
      setSent(
        translate('Hello {name}, your online shop account is ready.', { name: customer.name }) + '\n' +
          translate('Website: {url}', { url: shopUrl }) + '\n' +
          translate('Phone: {phone}', { phone: customer.phone ?? '' }) + '\n' +
          translate('Password: {password}', { password })
      )
    } catch (err) {
      setError(apiError(err, translate('Could not save the password.')))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    setError('')
    try {
      onChanged(await customerService.removeOnlineAccess(customer.id))
      onClose()
    } catch (err) {
      setError(apiError(err, translate('Could not remove online access.')))
      setSaving(false)
    }
  }

  const copy = async () => {
    if (!sent) return
    try {
      await navigator.clipboard.writeText(sent)
      setCopied(true)
    } catch {
      setError(translate('Could not copy. Select the text and copy it yourself.'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Online shop access')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Globe size={20} className="text-blue-600" /> {t('Online shop access')}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {customer.name} · {customer.phone || t('no phone')}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        {sent ? (
          <div className="space-y-4 p-5">
            <p className="flex items-center gap-2 font-semibold text-emerald-700">
              <Check size={18} /> {hadAccount ? t('Password changed') : t('Account created')}
            </p>
            <p className="text-sm text-slate-600">{t('Send this to the customer on Telegram. The password is not shown again.')}</p>
            <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-sm text-slate-800">
              {sent}
            </pre>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2">
              <button
                onClick={copy}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t('Copied') : t('Copy message')}
              </button>
              <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-600">
                {t('Done')}
              </button>
            </div>
          </div>
        ) : !customer.phone ? (
          <div className="p-5 text-sm text-slate-600">
            {t('Customers sign in with their phone number. Edit this customer and add a phone number first.')}
          </div>
        ) : !customer.is_active ? (
          <div className="p-5 text-sm text-slate-600">{t('This customer is deactivated. Activate them first.')}</div>
        ) : (
          <form onSubmit={submit} className="space-y-4 p-5">
            <p
              className={`rounded-lg px-3 py-2 text-sm ${
                hasAccount ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-600'
              }`}
            >
              {hasAccount
                ? translate('This customer can sign in to the online shop. Set a new password if they forgot it — they will be signed out everywhere.')
                : translate('This customer can’t sign in yet. Set a password to create their online account.')}
            </p>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                {hasAccount ? translate('New password') : translate('Password')}
              </span>
              <div className="flex gap-2">
                <input
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setError('')
                  }}
                  minLength={6}
                  maxLength={128}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setPassword(randomPassword())}
                  title={t('Make a new random password')}
                  aria-label={t('Make a new random password')}
                  className="rounded-lg border border-slate-200 px-3 text-slate-500 hover:bg-slate-50"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
              <span className="mt-1 block text-xs text-slate-400">
                {t('At least 6 characters. They sign in with {phone} and this password.', { phone: customer.phone ?? '' })}
              </span>
            </label>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <KeyRound size={16} />
              {saving ? t('Saving…') : hasAccount ? t('Set new password') : t('Create online account')}
            </button>

            {hasAccount &&
              (confirmRemove ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p>{t('Turn off online sign-in for {name}? Their orders and history are kept.', { name: customer.name })}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(false)}
                      className="flex-1 rounded-lg border border-slate-200 bg-white py-2 text-slate-600"
                    >
                      {t('Keep access')}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={remove}
                      className="flex-1 rounded-lg bg-red-600 py-2 font-semibold text-white disabled:opacity-50"
                    >
                      {t('Yes, remove access')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  className="w-full text-center text-sm font-semibold text-red-600 hover:underline"
                >
                  {t('Remove online access…')}
                </button>
              ))}
          </form>
        )}
      </div>
    </div>
  )
}
