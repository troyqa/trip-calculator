import type { Fuel } from './types'

export type FuelPrices = Partial<Record<Fuel, number>>

export interface PriceData {
  source: { name: string; url: string }
  /** YYYY-MM-DD */
  date: string
  regions: Record<string, FuelPrices>
  networks: Record<string, Record<string, FuelPrices>>
}

/** Мінфін не має окремого рядка для Києва й Севастополя. */
export const priceRegionOf = (code: string | undefined) => (code === 'UA-30' ? 'UA-32' : code)

const average = (values: number[]) => Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100

/** Ціна області або середня по Україні, якщо область без даних. */
export function regionPrice(data: PriceData, region: string | undefined, fuel: Fuel): { price: number; national: boolean } | null {
  const code = priceRegionOf(region)
  const own = code ? data.regions[code]?.[fuel] : undefined
  if (own) return { price: own, national: false }
  const all = Object.values(data.regions).flatMap((r) => (r[fuel] ? [r[fuel]] : []))
  return all.length ? { price: average(all), national: true } : null
}

const BRANDS: [RegExp, string][] = [
  [/^(окко|okko)/i, 'ОККО'],
  [/^wog/i, 'WOG'],
  [/^(укрнафта|ukrnafta)/i, 'UKRNAFTA'],
  [/^(упг|upg)/i, 'UPG'],
  [/^(амік|amic|лукойл)/i, 'AMIC'],
  [/^(брсм|brsm)/i, 'БРСМ-Нафта'],
  [/^(паралель|paral+el+)/i, 'Parallel'],
  [/^(авантаж|avantage)/i, 'Авантаж 7'],
  [/^(атан|atan)/i, 'ATAN'],
  [/^(укр-?петроль|ukr-?petrol)/i, 'Укр-Петроль'],
  [/^(shell|шелл)/i, 'Shell'],
  [/(socar|сокар)/i, 'SOCAR'],
  [/^brent ?oil/i, 'Brent Oil'],
  [/^sun ?oil/i, 'Sun Oil'],
  [/^(татнефть|tatneft)/i, 'Татнефть'],
  [/^(гранд ?петрол|grand ?petrol)/i, 'Grand Petrol'],
  [/^(барс|bars)$/i, 'BARS'],
  [/^(авіас|avias)/i, 'Авіас'],
  [/^(klo|кло)/i, 'KLO'],
  [/^(мотто|motto)/i, 'Motto'],
  [/^(chipo|чіпо)/i, 'Chipo'],
  [/^(mango|манго)/i, 'Mango'],
  [/^(marshal|маршал)/i, 'Marshal'],
  [/^(автотранс)/i, 'Автотранс'],
  [/^(рур груп|rur)/i, 'RUR Group'],
]

/** Загальні слова, які в OpenStreetMap інколи стоять замість назви мережі. */
const GENERIC = /^(азс|азк|агзс|агзп|агнкс.*|газ|пропан|метан|маркет|заправка|автозаправка|газов[ае] запра.*|автогаз|бензин)$/i

/** Єдина назва мережі для різних написань в OpenStreetMap і на Мінфіні. */
export function brandName(raw: string): string {
  if (GENERIC.test(raw.trim())) return ''
  const text = raw.replace(/^(азс|азк|агзс|агзп)\s+/i, '').replace(/[«»"“”]/g, '').trim()
  return BRANDS.find(([re]) => re.test(text))?.[1] ?? text
}

export function networkPrice(data: PriceData | null, region: string | undefined, brand: string, fuel: Fuel): number | null {
  const code = priceRegionOf(region)
  if (!data || !code || !brand) return null
  const entry = Object.entries(data.networks[code] ?? {}).find(([name]) => brandName(name) === brand)
  return entry?.[1][fuel] ?? null
}
