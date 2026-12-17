import { create } from 'zustand'

import { km } from './km'

// The app's languages. English text is the key; km.ts gives the Khmer for it.
export type Lang = 'en' | 'km'

const STORAGE_KEY = 'mm_lang'

function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved === 'en' || saved === 'km' ? saved : 'km'
}

interface LangState {
  lang: Lang
  setLang: (lang: Lang) => void
}

export const useLang = create<LangState>((set) => ({
  lang: initialLang(),
  setLang: (lang) => {
    localStorage.setItem(STORAGE_KEY, lang)
    document.documentElement.lang = lang
    set({ lang })
  },
}))

document.documentElement.lang = useLang.getState().lang

export type Vars = Record<string, string | number>

// Translate English text; {name} placeholders are filled from vars.
// Text with no Khmer yet stays in English.
export function translate(text: string, vars?: Vars, lang: Lang = useLang.getState().lang): string {
  const out = lang === 'km' ? km[text] ?? text : text
  if (!vars) return out
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

// In components: const t = useT(); t('Save'); t('{n} items', { n })
export function useT() {
  const lang = useLang((s) => s.lang)
  return (text: string, vars?: Vars) => translate(text, vars, lang)
}

// Locale for dates and times shown on screen (Khmer month and day names in Khmer)
export function dateLocale(lang: Lang = useLang.getState().lang): string {
  return lang === 'km' ? 'km-KH' : 'en-GB'
}
