import type { Lang } from './types'

const locale = (lang: Lang) => (lang === 'uk' ? 'uk-UA' : 'en-GB')
const cache = new Map<string, Intl.NumberFormat>()

export function num(value: number, lang: Lang, digits = 0, fixed = false): string {
  const key = `${lang}${digits}${fixed}`
  let f = cache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locale(lang), { maximumFractionDigits: digits, minimumFractionDigits: fixed ? digits : 0 })
    cache.set(key, f)
  }
  return f.format(value)
}

export const money = (value: number, lang: Lang) => `${num(value, lang)}\u00a0₴`
export const km = (value: number, lang: Lang) => `${num(value, lang, value < 10 ? 1 : 0)}\u00a0${lang === 'uk' ? 'км' : 'km'}`
export const litres = (value: number, lang: Lang) => `${num(value, lang, 1)}\u00a0${lang === 'uk' ? 'л' : 'L'}`

export function duration(minutes: number, lang: Lang): string {
  const m = Math.max(1, Math.round(minutes))
  const h = Math.floor(m / 60)
  const rest = m % 60
  const [hu, mu] = lang === 'uk' ? ['год', 'хв'] : ['h', 'min']
  return [h ? `${h}\u00a0${hu}` : '', rest || !h ? `${rest}\u00a0${mu}` : ''].filter(Boolean).join(' ')
}

export const shortDate = (iso: string) => iso.split('-').reverse().join('.')

export const clock = (d: Date, lang: Lang) => d.toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' })

/** Число з поля вводу: приймає кому й крапку. */
export function parseNum(text: string): number | null {
  const t = text.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null
  return Number(t)
}
