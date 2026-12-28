import type { Car, Fuel, Place, Settings } from './types'
import { FUELS } from './types'

/** Усе, що потрібно, щоб в іншої людини вийшли той самий маршрут і та сама сума. */
export interface Shared {
  places: Place[]
  car: Pick<Car, 'consumption' | 'fuel' | 'tank' | 'level'>
  price: number | null
  /** Номер варіанта маршруту. */
  variant: number
  settings: Pick<Settings, 'roundTrip' | 'directReturn' | 'people' | 'driverPays' | 'wearOn' | 'wearRate' | 'parking' | 'tolls' | 'food'>
}

const n = (v: string | null, min: number, max: number): number | null => {
  if (v === null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) && x >= min && x <= max ? x : null
}

export function encodeShare(s: Shared): string {
  const q = new URLSearchParams()
  for (const p of s.places) q.append('p', `${p.lat.toFixed(5)},${p.lng.toFixed(5)},${p.name}`)
  const set = (k: string, v: number | null | false) => {
    if (v !== null && v !== false) q.set(k, String(v))
  }
  set('c', s.car.consumption)
  q.set('f', s.car.fuel)
  set('t', s.car.tank)
  set('l', s.car.level)
  set('uah', s.price)
  set('v', s.variant || null)
  set('n', s.settings.people)
  if (s.settings.roundTrip) q.set('rt', s.settings.directReturn ? '2' : '1')
  if (!s.settings.driverPays) q.set('d', '0')
  if (s.settings.wearOn) set('w', s.settings.wearRate)
  set('pk', s.settings.parking)
  set('tl', s.settings.tolls)
  set('fd', s.settings.food)
  return q.toString()
}

export function decodeShare(hash: string): Shared | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const places = q.getAll('p').flatMap((raw): Place[] => {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(.*)$/s.exec(raw)
    if (!m) return []
    const lat = Number(m[1])
    const lng = Number(m[2])
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [{ lat, lng, name: m[3].slice(0, 120) || `${m[1]}, ${m[2]}` }] : []
  })
  if (places.length < 2) return null
  const fuel = q.get('f') as Fuel
  const wear = n(q.get('w'), 0, 1000)
  return {
    places: places.slice(0, 25),
    car: {
      consumption: n(q.get('c'), 0.1, 100),
      fuel: FUELS.includes(fuel) ? fuel : 'a95',
      tank: n(q.get('t'), 1, 1000),
      level: n(q.get('l'), 0, 1000),
    },
    price: n(q.get('uah'), 0.01, 1000),
    variant: Math.round(n(q.get('v'), 0, 3) ?? 0),
    settings: {
      roundTrip: q.has('rt'),
      directReturn: q.get('rt') === '2',
      people: Math.round(n(q.get('n'), 1, 60) ?? 1),
      driverPays: q.get('d') !== '0',
      wearOn: wear !== null,
      wearRate: wear,
      parking: n(q.get('pk'), 0, 1e6),
      tolls: n(q.get('tl'), 0, 1e6),
      food: n(q.get('fd'), 0, 1e6),
    },
  }
}
