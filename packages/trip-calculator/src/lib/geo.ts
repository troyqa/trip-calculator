import type { LatLng } from './types'

const R = 6371.0088
const rad = Math.PI / 180

export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Розкодовує polyline6 з OSRM у [lat, lng]. */
export function decodePolyline(str: string, precision = 6): [number, number][] {
  const factor = 10 ** precision
  const out: [number, number][] = []
  let i = 0
  let lat = 0
  let lng = 0
  const next = () => {
    let shift = 0
    let result = 0
    let byte: number
    do {
      byte = str.charCodeAt(i++) - 63
      result |= (byte & 31) << shift
      shift += 5
    } while (byte >= 32)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < str.length) {
    lat += next()
    lng += next()
    out.push([lat / factor, lng / factor])
  }
  return out
}

export interface Hit {
  index: number
  /** Кілометр маршруту. */
  km: number
  /** Відстань до дороги по прямій, м. */
  offMeters: number
}

/**
 * Для кожної точки знаходить найближче місце на лінії в межах maxMeters.
 * totalKm розтягує геометричну довжину до довжини, яку назвав сервіс маршрутів.
 */
export function nearLine(points: LatLng[], line: [number, number][], maxMeters: number, totalKm: number): Hit[] {
  if (line.length < 2) return []
  const kx = 111.32 * Math.cos(line[Math.floor(line.length / 2)][0] * rad)
  const ky = 110.574
  const limit = maxMeters / 1000
  const cell = Math.max(limit, 2)
  const key = (x: number, y: number) => x * 100_003 + y

  const xs = line.map((p) => p[1] * kx)
  const ys = line.map((p) => p[0] * ky)
  const along = [0]
  const grid = new Map<number, number[]>()
  for (let i = 1; i < line.length; i++) {
    along.push(along[i - 1] + distanceKm({ lat: line[i - 1][0], lng: line[i - 1][1] }, { lat: line[i][0], lng: line[i][1] }))
    const x0 = Math.floor((Math.min(xs[i - 1], xs[i]) - limit) / cell)
    const x1 = Math.floor((Math.max(xs[i - 1], xs[i]) + limit) / cell)
    const y0 = Math.floor((Math.min(ys[i - 1], ys[i]) - limit) / cell)
    const y1 = Math.floor((Math.max(ys[i - 1], ys[i]) + limit) / cell)
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const k = key(x, y)
        const bucket = grid.get(k)
        if (bucket) bucket.push(i)
        else grid.set(k, [i])
      }
  }
  const scale = along[along.length - 1] > 0 ? totalKm / along[along.length - 1] : 1

  const hits: Hit[] = []
  points.forEach((p, index) => {
    const x = p.lng * kx
    const y = p.lat * ky
    let best = Infinity
    let km = 0
    for (const i of grid.get(key(Math.floor(x / cell), Math.floor(y / cell))) ?? []) {
      const dx = xs[i] - xs[i - 1]
      const dy = ys[i] - ys[i - 1]
      const len2 = dx * dx + dy * dy
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - xs[i - 1]) * dx + (y - ys[i - 1]) * dy) / len2))
      const d = Math.hypot(xs[i - 1] + t * dx - x, ys[i - 1] + t * dy - y)
      if (d < best) {
        best = d
        km = (along[i - 1] + t * (along[i] - along[i - 1])) * scale
      }
    }
    if (best <= limit) hits.push({ index, km, offMeters: best * 1000 })
  })
  return hits
}

/** Ділить лінію на частини «туди» й «назад» за часткою пройденої довжини. */
export function splitLine(line: [number, number][], fraction: number): [[number, number][], [number, number][]] {
  if (fraction >= 1 || line.length < 2) return [line, []]
  const along = [0]
  for (let i = 1; i < line.length; i++)
    along.push(along[i - 1] + distanceKm({ lat: line[i - 1][0], lng: line[i - 1][1] }, { lat: line[i][0], lng: line[i][1] }))
  const target = along[along.length - 1] * fraction
  const at = Math.max(1, along.findIndex((d) => d >= target))
  return [line.slice(0, at + 1), line.slice(at)]
}
