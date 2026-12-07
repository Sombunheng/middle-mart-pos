import { useState, type FormEvent } from 'react'
import { ExternalLink, LocateFixed, MapPin, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'

import type { Customer, CustomerInput } from '../../types/customer'
import { apiError } from '../../services/customerService'
import { mapLinkFrom } from './mapLink'

interface CustomerFormModalProps {
  customer: Customer | null // null = add new
  onSave: (data: CustomerInput) => Promise<void>
  onClose: () => void
}

export default function CustomerFormModal({ customer, onSave, onClose }: CustomerFormModalProps) {
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [mapInput, setMapInput] = useState(customer?.map_url ?? '')
  const [creditLimit, setCreditLimit] = useState(
    customer ? String(Number(customer.credit_limit_usd)) : '0'
  )

  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [locationError, setLocationError] = useState('')

  const mapLink = mapLinkFrom(mapInput)
  const mapInvalid = mapInput.trim() !== '' && !mapLink

  // Fill the map field with the phone / computer's GPS position
  const useCurrentLocation = () => {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('This device cannot share its location.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMapInput(`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`)
        setLocating(false)
      },
      (err) => {
        setLocating(false)
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Allow location for this site and try again.'
            : 'Could not get the location. Try again, or paste a Google Maps link.'
        )
      },
      { enableHighAccuracy: true, timeout: 15000 }
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Customer name is required.')
      return
    }
    const limit = Number(creditLimit)
    if (!Number.isFinite(limit) || limit < 0) {
      setError('Credit limit must be 0 or more.')
      return
    }
    if (mapInvalid) {
      setError('The home location is not a Google Maps link or GPS numbers.')
      return
    }

    setSaving(true)
    try {
      await onSave({
        name: name.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        map_url: mapInput.trim() || null,
        credit_limit_usd: Math.round(limit * 100) / 100,
      })
    } catch (err) {
      setError(apiError(err, 'Could not save the customer.'))
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h2 className="text-xl font-semibold text-slate-800">
            {customer ? 'Edit Customer' : 'Add Customer'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto p-5">
            <div>
              <label className={labelClass}>
                Name <span className="text-red-500">*</span>
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ឈ្មោះអតិថិជន / Customer name"
                maxLength={150}
                required
                disabled={saving}
                className={inputClass}
                autoFocus
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="012 345 678"
                  type="tel"
                  maxLength={30}
                  disabled={saving}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Credit limit ($)</label>
                <input
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={saving}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Address</label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House no, street, village, commune…"
                rows={2}
                disabled={saving}
                className={`${inputClass} resize-none`}
              />
            </div>

            {/* Home location */}
            <div className="rounded-xl border border-slate-200 p-4">
              <label className={`${labelClass} flex items-center gap-1.5`}>
                <MapPin size={16} className="text-blue-600" />
                Home location (for QR code)
              </label>
              <p className="mb-2 text-xs text-slate-500">
                In Google Maps, drop a pin on the house → Share → Copy link, and paste it here.
                Or type GPS numbers like <span className="font-mono">11.5564, 104.9282</span>.
              </p>

              <input
                value={mapInput}
                onChange={(e) => setMapInput(e.target.value)}
                placeholder="https://maps.app.goo.gl/…"
                disabled={saving}
                className={`${inputClass} ${mapInvalid ? 'border-red-300 focus:border-red-500 focus:ring-red-100' : ''}`}
              />
              {mapInvalid && (
                <p className="mt-1 text-xs text-red-600">
                  Not a Google Maps link or GPS numbers.
                </p>
              )}

              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  disabled={saving || locating}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <LocateFixed size={15} />
                  {locating ? 'Getting location…' : 'Use my current location'}
                </button>
                {mapInput && (
                  <button
                    type="button"
                    onClick={() => setMapInput('')}
                    disabled={saving}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-500 hover:bg-red-50"
                  >
                    Remove location
                  </button>
                )}
              </div>
              {locationError && <p className="mt-2 text-xs text-red-600">{locationError}</p>}

              {mapLink && (
                <div className="mt-3 flex items-center gap-4 rounded-lg bg-slate-50 p-3">
                  <div className="rounded-md bg-white p-1.5">
                    <QRCodeSVG value={mapLink} size={88} level="M" />
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-slate-700">QR preview</p>
                    <p className="text-xs text-slate-500">Scan to open the home location.</p>
                    <a
                      href={mapLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Check on Google Maps <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}
          </div>

          {/* Buttons */}
          <div className="flex justify-end gap-2 border-t border-slate-100 p-5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : customer ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
