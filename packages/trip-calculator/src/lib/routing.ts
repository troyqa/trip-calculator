import { decodePolyline } from './geo'
import type { LatLng, Route } from './types'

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

const cache = new Map<string, Route>()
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

export async function fetchRoute(points: LatLng[], roundTrip: boolean, directReturn: boolean, signal: AbortSignal): Promise<Route> {
  const all = tripPoints(points, roundTrip, directReturn)
  const coords = all.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';')
  const hit = cache.get(coords)
  if (hit) return { ...hit, outboundLegs: points.length - 1 }

  let noRoute = false
  for (const server of SERVERS) {
    try {
      await gap(signal)
      const timeout = AbortSignal.timeout(15_000)
      const res = await fetch(`${server.url}${coords}?overview=full&geometries=polyline6&steps=false`, { signal: AbortSignal.any([signal, timeout]) })
      const json = (await res.json()) as OsrmResponse
      if (json.code === 'NoRoute' || json.code === 'NoSegment') {
        noRoute = true
        break
      }
      const route = json.routes?.[0]
      if (json.code !== 'Ok' || !route) throw new Error(json.code)
      const result: Route = {
        legs: route.legs.map((l) => ({ distanceKm: l.distance / 1000, durationMin: l.duration / 60 })),
        outboundLegs: points.length - 1,
        path: decodePolyline(route.geometry),
        snapMeters: Math.max(0, ...(json.waypoints ?? []).map((w) => w.distance)),
        service: server.name,
      }
      cache.set(coords, result)
      return result
    } catch (e) {
      if (signal.aborted) throw e
    }
  }
  throw new RouteError(noRoute ? 'no-route' : 'network')
}
