import type { LatLng } from './types'

/** Точка з посилання: координати або лише назва, яку ще треба знайти. */
export interface ImportedPoint {
  name?: string
  lat?: number
  lng?: number
}

export type ImportResult =
  | { kind: 'points'; points: ImportedPoint[] }
  | { kind: 'short'; hints: ImportedPoint[] }
  | { kind: 'none' }

const MODE = 'travelmode=driving'
const coord = (p: LatLng) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`

/**
 * Посилання «Прокласти маршрут». За документацією Google приймає до 9 проміжних точок,
 * а в мобільних браузерах до 3, тож довший маршрут ділиться на частини зі спільною точкою.
 */
export function exportLinks(points: LatLng[], maxWaypoints = 9): string[] {
  const links: string[] = []
  const step = maxWaypoints + 1
  for (let start = 0; start < points.length - 1; start += step) {
    const part = points.slice(start, start + step + 1)
    const middle = part.slice(1, -1)
    links.push(
      `https://www.google.com/maps/dir/?api=1&origin=${coord(part[0])}&destination=${coord(part[part.length - 1])}` +
        (middle.length ? `&waypoints=${middle.map(coord).join('%7C')}` : '') +
        `&${MODE}`,
    )
  }
  return links
}

const COORD = /^\s*\(?(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\)?\s*$/

function fromText(text: string): ImportedPoint | null {
  const value = text.trim()
  if (!value) return null
  const m = COORD.exec(value)
  if (m) {
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }
  }
  return { name: value }
}

interface Node {
  id: number
  type: string
  value: string
  children: Node[]
}

/** Параметр data= у посиланнях Google: дерево !<номер><тип><значення>, де m містить кількість нащадків. */
export function parseData(data: string): Node[] {
  const tokens = data
    .split('!')
    .filter(Boolean)
    .map((t) => /^(\d+)([a-z])(.*)$/s.exec(t))
    .filter((m) => m !== null)
    .map((m) => ({ id: Number(m[1]), type: m[2], value: m[3], children: [] as Node[] }))
  let i = 0
  const read = (end: number): Node[] => {
    const out: Node[] = []
    while (i < end && i < tokens.length) {
      const node = tokens[i++]
      if (node.type === 'm') node.children = read(Math.min(tokens.length, i + (Number(node.value) || 0)))
      out.push(node)
    }
    return out
  }
  return read(tokens.length)
}

function latLngOf(node: Node): LatLng | null {
  const lng = node.children.find((c) => c.id === 1 && c.type === 'd')
  const lat = node.children.find((c) => c.id === 2 && c.type === 'd')
  return lat && lng ? { lat: Number(lat.value), lng: Number(lng.value) } : null
}

/** Координати точок маршруту в порядку слідування; null там, де Google їх не записав. */
function routeCoords(nodes: Node[]): (LatLng | null)[] {
  for (const node of nodes) {
    if (node.id === 4 && node.type === 'm') {
      const stops = node.children.filter((c) => c.id === 1 && c.type === 'm')
      if (stops.length >= 2) {
        return stops.map((s) => {
          const at = s.children.find((c) => c.id === 2 && c.type === 'm')
          return at ? latLngOf(at) : null
        })
      }
    }
    const deeper = routeCoords(node.children)
    if (deeper.length) return deeper
  }
  return []
}

const clean = (segment: string) => {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' ')).trim()
  } catch {
    return segment.replace(/\+/g, ' ').trim()
  }
}

const isShort = (u: URL) => u.hostname === 'maps.app.goo.gl' || (u.hostname === 'goo.gl' && u.pathname.startsWith('/maps')) || u.hostname === 'g.co'
const isGoogleMaps = (u: URL) =>
  /^maps\.google\.[a-z.]+$/.test(u.hostname) || (/^(www\.)?google\.[a-z.]+$/.test(u.hostname) && u.pathname.startsWith('/maps'))

export function findUrl(text: string): URL | null {
  const m = /(?<![\w.-])(?:https?:\/\/)?(?:www\.)?(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.[a-z.]+|google\.[a-z.]+\/maps)[^\s<>"]*/i.exec(text)
  if (!m) return null
  try {
    return new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`)
  } catch {
    return null
  }
}

/** Назви точок із тексту, який Google Maps додає поруч із коротким посиланням. */
export function hintsFromText(text: string): ImportedPoint[] {
  const lines = text
    .replace(/https?:\/\/\S+/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) return []
  const first = lines[0]
  const pair = /^(?:від|from)\s+(.+?)\s+(?:до|to)\s+(.+?)$/i.exec(first) ?? /^(.+?)\s+to\s+(.+?)$/i.exec(first)
  if (pair) return [{ name: pair[1].trim() }, { name: pair[2].replace(/[.:]$/, '').trim() }]
  if (first.length > 80) return []
  return [{ name: lines[1] && lines[1].length < 100 && /,/.test(lines[1]) ? lines[1] : first }]
}

export function parseGoogleMaps(text: string): ImportResult {
  const url = findUrl(text)
  if (!url) return { kind: 'none' }
  if (isShort(url)) return { kind: 'short', hints: hintsFromText(text) }
  if (!isGoogleMaps(url)) return { kind: 'none' }

  const points = pointsFromUrl(url)
  return points.length ? { kind: 'points', points } : { kind: 'none' }
}

function pointsFromUrl(url: URL): ImportedPoint[] {
  const q = url.searchParams
  const list = (...values: (string | null | undefined)[]) =>
    values.flatMap((v) => (v ? [fromText(v)] : [])).filter((p) => p !== null)

  // Офіційний формат: ?api=1&origin=&waypoints=&destination=
  if (q.get('destination') || q.get('origin')) {
    return list(q.get('origin'), ...(q.get('waypoints')?.split('|') ?? []), q.get('destination'))
  }
  // Старий формат: ?saddr=&daddr=A+to:B
  if (q.get('daddr') || q.get('saddr')) {
    return list(q.get('saddr'), ...(q.get('daddr')?.split(/\s+to:/) ?? []))
  }

  const path = url.pathname.replace(/^\/maps/, '')
  const data = /\/data=([^/?]+)/.exec(path)?.[1] ?? ''
  const nodes = parseData(clean(data))

  if (path.startsWith('/dir/')) {
    const segments = path.slice(5).split('/')
    const end = segments.findIndex((s) => s.startsWith('@') || s.startsWith('data=') || s.startsWith('am='))
    const names = (end === -1 ? segments : segments.slice(0, end)).map(clean)
    while (names.length && !names[names.length - 1] && end === -1) names.pop()
    const coords = routeCoords(nodes)
    return names
      .map((name, i): ImportedPoint | null => {
        const own = fromText(name)
        if (own?.lat !== undefined) return own
        const at = coords.length === names.length ? coords[i] : null
        return at ? { ...at, ...(name ? { name } : {}) } : own
      })
      .filter((p) => p !== null)
  }

  const place = /^\/place\/([^/]+)/.exec(path)
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(clean(data))
  const view = /\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path)
  if (place) {
    const own = fromText(clean(place[1]))
    if (own?.lat !== undefined) return [own]
    const at = pin ?? view
    return at ? [{ ...own, lat: Number(at[1]), lng: Number(at[2]) }] : own ? [own] : []
  }

  const search = /^\/search\/([^/@]+)/.exec(path)
  const query = q.get('query') ?? q.get('q') ?? q.get('ll') ?? (search ? clean(search[1]) : null)
  if (query) return list(query)
  return view ? [{ lat: Number(view[1]), lng: Number(view[2]) }] : []
}
