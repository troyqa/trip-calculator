import { decodePolyline } from './geo'
import type { LatLng, Leg, Route } from './types'

/** Обидва сервери відкриті й просять не більше одного запиту на секунду. */
const SERVERS = [
  { name: 'FOSSGIS', url: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/' },
  { name: 'OSRM demo', url: 'https://router.project-osrm.org/route/v1/driving/' },
]
const MIN_GAP = 1100

export class RouteError extends Error {
  constructor(readonly code: 'no-route' | 'network') {
    super(code)
  }
}

interface OsrmResponse {
  code: string
  routes?: { distance: number; duration: number; geometry: string; legs: { distance: number; duration: number }[] }[]
  waypoints?: { distance: number }[]
}

interface Found {
  legs: Leg[]
  path: [number, number][]
  snapMeters: number
  service: string
}

const cache = new Map<string, Found[]>()
let lastRequest = 0

async function gap(signal: AbortSignal) {
  const wait = lastRequest + MIN_GAP - Date.now()
  lastRequest = Math.max(Date.now(), lastRequest + MIN_GAP)
  if (wait > 0)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, wait)
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(signal.reason)
      })
    })
  signal.throwIfAborted()
}

/** Точки всього шляху: туди, а за потреби й назад (через ті самі зупинки або прямо). */
export function tripPoints(points: LatLng[], roundTrip: boolean, directReturn: boolean): LatLng[] {
  if (!roundTrip) return points
  return directReturn ? [...points, points[0]] : [...points, ...points.slice(0, -1).reverse()]
}

/** Один запит до сервісу. Варіанти він дає лише для двох точок без зупинок. */
async function request(points: LatLng[], signal: AbortSignal): Promise<Found[]> {
  const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';')
  const hit = cache.get(coords)
  if (hit) return hit

  let noRoute = false
  for (const server of SERVERS) {
    try {
      await gap(signal)
      const timeout = AbortSignal.timeout(15_000)
      const variants = points.length === 2 ? '&alternatives=3' : ''
      const res = await fetch(`${server.url}${coords}?overview=full&geometries=polyline6&steps=false${variants}`, { signal: AbortSignal.any([signal, timeout]) })
      const json = (await res.json()) as OsrmResponse
      if (json.code === 'NoRoute' || json.code === 'NoSegment') {
        noRoute = true
        break
      }
      if (json.code !== 'Ok' || !json.routes?.length) throw new Error(json.code)
      const snapMeters = Math.max(0, ...(json.waypoints ?? []).map((w) => w.distance))
      const found = json.routes.map((route) => ({
        legs: route.legs.map((l) => ({ distanceKm: l.distance / 1000, durationMin: l.duration / 60 })),
        path: decodePolyline(route.geometry),
        snapMeters,
        service: server.name,
      }))
      cache.set(coords, found)
      return found
    } catch (e) {
      if (signal.aborted) throw e
    }
  }
  throw new RouteError(noRoute ? 'no-route' : 'network')
}

const length = (f: { legs: Leg[] }) => f.legs.reduce((s, l) => s + l.distanceKm, 0)

/** До кожного шляху туди добирає найближчий за довжиною шлях назад. */
export function pairVariants(there: Found[], back: Found[]): Route[] {
  return there.map((t) => {
    const b = back.reduce((x, y) => (Math.abs(length(y) - length(t)) < Math.abs(length(x) - length(t)) ? y : x))
    return { ...t, legs: [...t.legs, ...b.legs], path: [...t.path, ...b.path.slice(1)], outboundLegs: t.legs.length, snapMeters: Math.max(t.snapMeters, b.snapMeters) }
  })
}

/** Варіанти маршруту: перший радить сервіс, решта можуть бути коротшими або зручнішими. */
export async function fetchRoutes(points: LatLng[], roundTrip: boolean, directReturn: boolean, signal: AbortSignal): Promise<Route[]> {
  if (roundTrip && points.length === 2) {
    const there = await request(points, signal)
    return pairVariants(there, await request([points[1], points[0]], signal))
  }
  const found = await request(tripPoints(points, roundTrip, directReturn), signal)
  return found.map((f) => ({ ...f, outboundLegs: points.length - 1 }))
}
