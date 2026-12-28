import { nearLine, splitLine } from './geo'
import { brandName } from './prices'
import type { Fuel, Route } from './types'

/** [широта, довгота, індекс бренду, індекс області, прапорці] */
interface StationsFile {
  updated: string
  regions: string[]
  brands: string[]
  items: [number, number, number, number, number][]
}

export interface Station {
  lat: number
  lng: number
  brand: string
  region: string | undefined
  /** null: в OpenStreetMap немає даних про пальне. */
  hasFuel: boolean | null
  allDay: boolean
  km: number
  offMeters: number
  back: boolean
}

/** Скільки метрів від дороги ще вважаємо «вздовж маршруту». */
export const CORRIDOR = 1500
const FLAG: Record<Fuel, number> = { a95: 1, a95p: 1, a92: 2, dp: 4, gas: 8 }

let loading: Promise<StationsFile> | null = null
export function loadStations() {
  loading ??= fetch('./data/stations.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<StationsFile>
    })
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

export function stationsAlong(file: StationsFile, route: Route, fuel: Fuel): Station[] {
  const total = route.legs.reduce((s, l) => s + l.distanceKm, 0)
  const outbound = route.legs.slice(0, route.outboundLegs).reduce((s, l) => s + l.distanceKm, 0)
  const points = file.items.map(([lat, lng]) => ({ lat, lng }))
  const [there, back] = splitLine(route.path, total > 0 ? outbound / total : 1)
  const make = (line: [number, number][], length: number, startKm: number, isBack: boolean) =>
    nearLine(points, line, CORRIDOR, length).map(({ index, km, offMeters }): Station => {
      const [lat, lng, brand, region, flags] = file.items[index]
      return {
        lat,
        lng,
        brand: brandName(file.brands[brand] ?? ''),
        region: file.regions[region],
        hasFuel: (flags & 15) === 0 ? null : (flags & FLAG[fuel]) !== 0,
        allDay: (flags & 16) !== 0,
        km: startKm + km,
        offMeters,
        back: isBack,
      }
    })
  return [...make(there, outbound, 0, false), ...(back.length > 1 ? make(back, total - outbound, outbound, true) : [])].sort((a, b) => a.km - b.km)
}

/** Відомі мережі перед кілометром, до якого треба заправитися: ближчі до нього, але не впритул одна до одної. */
export function adviseStations(stations: Station[], stopKm: number, count = 3): Station[] {
  const before = stations.filter((s) => s.km <= stopKm && s.hasFuel !== false && s.brand)
  const near = before.filter((s) => s.offMeters <= 400)
  const pool = near.length >= count ? near : before
  const picked: Station[] = []
  for (const s of [...pool].reverse()) {
    if (picked.length === count) break
    if (picked.every((p) => p.km - s.km >= 8)) picked.push(s)
  }
  return picked.reverse()
}
