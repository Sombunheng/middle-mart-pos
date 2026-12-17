import { useLang, type Lang } from '../i18n'

const OPTIONS: { value: Lang; label: string }[] = [
  { value: 'km', label: 'ខ្មែរ' },
  { value: 'en', label: 'EN' },
]

// Two-button switch between Khmer and English; the choice is kept on this device
export default function LanguageSwitch() {
  const { lang, setLang } = useLang()

  return (
    <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold" role="group" aria-label="Language">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => setLang(o.value)}
          aria-pressed={lang === o.value}
          className={`rounded-md px-2.5 py-1 transition ${
            lang === o.value ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
