import { createPortal } from 'react-dom'
import { ExternalLink, MapPin, Printer, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'

import type { Customer } from '../../types/customer'
import { useShop } from '../../stores/shopSettings'
import { useT } from '../../i18n'

interface LocationQrModalProps {
  customer: Customer & { map_url: string }
  onClose: () => void
}

// Card with the customer's name, phone, address and a QR code of their home.
function LocationCard({ customer, qrSize }: { customer: Customer & { map_url: string }; qrSize: number }) {
  const SHOP = useShop()
  return (
    <div className="text-center text-black">
      <p className="text-xs font-semibold text-slate-500 print:text-black">{SHOP.name_km} · {SHOP.name_en}</p>
      <p className="mt-2 text-xl font-bold">{customer.name}</p>
      {customer.phone && <p className="text-sm">{customer.phone}</p>}
      <div className="mx-auto my-4 inline-block rounded-xl border border-slate-200 bg-white p-3 print:border-black">
        <QRCodeSVG value={customer.map_url} size={qrSize} level="M" marginSize={0} />
      </div>
      <p className="flex items-center justify-center gap-1 text-sm font-semibold">
        <MapPin size={14} /> ស្កេនដើម្បីមើលទីតាំងផ្ទះ
      </p>
      <p className="text-xs text-slate-500 print:text-black">Scan to open home location</p>
      {customer.address && <p className="mt-3 text-sm">{customer.address}</p>}
    </div>
  )
}

export default function LocationQrModal({ customer, onClose }: LocationQrModalProps) {
  const t = useT()
  const print = () => {
    const style = document.createElement('style')
    style.textContent = '@page { size: 80mm auto; margin: 6mm; }'
    document.head.appendChild(style)
    window.print()
    style.remove()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={t('Home location QR for {name}', { name: customer.name })}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">{t('Home location QR')}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          <LocationCard customer={customer} qrSize={200} />
        </div>

        <div className="flex gap-2 border-t border-slate-100 p-4">
          <a
            href={customer.map_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={16} /> {t('Open map')}
          </a>
          <button
            onClick={print}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Printer size={16} /> {t('Print')}
          </button>
        </div>
      </div>

      {/* Copy used for printing (see #print-area in index.css) */}
      {createPortal(
        <div id="print-area">
          <div className="w-[68mm]">
            <LocationCard customer={customer} qrSize={180} />
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
