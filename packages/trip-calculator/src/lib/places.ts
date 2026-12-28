import { distanceKm } from './geo'
import { regionName } from './regions'
import { translit } from './translit'
import type { Lang, LatLng, Place } from './types'

/** [назва, широта, довгота, тип 0 місто / 1 селище / 2 село, індекс області, населення, стара назва?] */
type Row = [string, number, number, number, number, number, string?]
interface PlacesFile {
  regions: string[]
  items: Row[]
}

export interface Suggestion extends Place {
  detail: string
}

interface Indexed {
  row: Row
  keys: string[]
}

let loading: Promise<{ file: PlacesFile; index: Indexed[] }> | null = null

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[’ʼ`´]/g, "'").replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()
}

export function loadPlaces() {
  loading ??= fetch('./data/places.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<PlacesFile>
    })
    .then((file) => ({
      file,
      index: file.items.map((row) => ({
        row,
        keys: [normalize(row[0]), translit(row[0]).toLowerCase(), ...(row[6] ? [normalize(row[6])] : [])],
      })),
    }))
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

const cityOf = (lang: Lang, kind: number) => (lang === 'uk' ? ['місто', 'місто або селище', 'село'] : ['city', 'town', 'village'])[kind]

export async function searchLocal(query: string, lang: Lang, limit = 6): Promise<Suggestion[]> {
  const q = normalize(query.replace(/^(м|с|смт|місто|село)\.?\s+/i, '')).split(',')[0]
  if (q.length < 2) return []
  const { file, index } = await loadPlaces()
  const scored: { row: Row; score: number }[] = []
  for (const { row, keys } of index) {
    let score = -1
    for (const k of keys) {
      if (k === q) score = Math.max(score, 4)
      else if (k.startsWith(q)) score = Math.max(score, 2)
      else if (q.length >= 3 && (k.includes(` ${q}`) || k.includes(`-${q}`))) score = Math.max(score, 1)
    }
    // Велике місто з відповідним початком важливіше за однойменне село.
    if (score >= 0) scored.push({ row, score: score + [3, 1.5, 0][row[3]] + Math.log10(row[5] + 1) / 3 })
  }
  scored.sort((a, b) => b.score - a.score)
  const cities = file.items.filter((r) => r[3] === 0)
  return scored.slice(0, limit).map(({ row }) => {
    const region = file.regions[row[4]]
    let detail = `${cityOf(lang, row[3])}, ${regionName(region, lang)}`
    if (row[3] === 2 && cities.length) {
      const at = { lat: row[1], lng: row[2] }
      const near = cities.reduce((a, b) => (distanceKm(at, { lat: b[1], lng: b[2] }) < distanceKm(at, { lat: a[1], lng: a[2] }) ? b : a))
      const km = Math.round(distanceKm(at, { lat: near[1], lng: near[2] }))
      detail += lang === 'uk' ? `, найближче місто ${near[0]}, ${km} км` : `, nearest city ${translit(near[0])}, ${km} km`
    }
    return { name: row[0], lat: row[1], lng: row[2], region, detail }
  })
}

/** Найближчий населений пункт: дає область і зрозумілу назву точки. */
export async function nearestPlace(at: LatLng): Promise<{ name: string; km: number; region: string } | null> {
  const { file } = await loadPlaces()
  let best: Row | null = null
  let bestD = Infinity
  for (const row of file.items) {
    const d = (row[1] - at.lat) ** 2 + ((row[2] - at.lng) * 0.65) ** 2
    if (d < bestD) {
      bestD = d
      best = row
    }
  }
  if (!best) return null
  const km = distanceKm(at, { lat: best[1], lng: best[2] })
  return km > 40 ? null : { name: best[0], km, region: file.regions[best[4]] }
}

interface PhotonResponse {
  features?: {
    geometry: { coordinates: [number, number] }
    properties: Partial<Record<'name' | 'street' | 'housenumber' | 'city' | 'district' | 'county' | 'state' | 'countrycode' | 'osm_value' | 'type', string>>
  }[]
}

const PHOTON = 'https://photon.komoot.io'

function fromPhoton(json: PhotonResponse): Suggestion[] {
  return (json.features ?? []).flatMap(({ geometry, properties: p }) => {
    if (p.countrycode === 'RU' || p.countrycode === 'BY') return []
    const address = [p.street, p.housenumber].filter(Boolean).join(', ')
    const title = p.name ?? address
    if (!title) return []
    const parts = [p.name && address, p.city !== title ? p.city : '', p.state].filter(Boolean)
    const short = p.city && p.city !== title ? `${title}, ${p.city}` : title
    return [{ name: short, detail: parts.join(', '), lat: geometry.coordinates[1], lng: geometry.coordinates[0] }]
  })
}

const photonCache = new Map<string, Suggestion[]>()

export async function searchOnline(query: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const q = query.trim()
  const hit = photonCache.get(q)
  if (hit) return hit
  const params = new URLSearchParams({ q, limit: '6', lat: '49', lon: '31.5', zoom: '6', bbox: '20,44,41,53' })
  const res = await fetch(`${PHOTON}/api/?${params}`, { signal: AbortSignal.any([AbortSignal.timeout(8000), ...(signal ? [signal] : [])]) })
  if (!res.ok) throw new Error(String(res.status))
  const list = fromPhoton((await res.json()) as PhotonResponse)
  photonCache.set(q, list)
  return list
}

/** Назва для точки з карти або геолокації. */
export async function describePoint(at: LatLng): Promise<Place> {
  const near = await nearestPlace(at).catch(() => null)
  let name = ''
  try {
    const res = await fetch(`${PHOTON}/reverse?lat=${at.lat.toFixed(5)}&lon=${at.lng.toFixed(5)}&limit=1`, { signal: AbortSignal.timeout(5000) })
    if (res.ok) name = fromPhoton((await res.json()) as PhotonResponse)[0]?.name ?? ''
  } catch {
    // Без сервісу адрес вистачить найближчого населеного пункту.
  }
  return { ...at, name: name || near?.name || `${at.lat.toFixed(4)}, ${at.lng.toFixed(4)}`, region: near?.region }
}

/** Знаходить точку за назвою: спершу за повним рядком онлайн, якщо це адреса, інакше серед населених пунктів. */
export async function findByName(name: string, lang: Lang): Promise<Place | null> {
  const parts = name.split(',').map((p) => p.trim()).filter(Boolean)
  const settlement = parts.length <= 1 || /^(.*(область|обл\.?|oblast|region)|україна|ukraine|\d{5})$/i.test(parts[1])
  if (settlement) {
    const local = (await searchLocal(parts[0] ?? '', lang, 1).catch(() => []))[0]
    if (local && [normalize(local.name), translit(local.name).toLowerCase()].includes(normalize(parts[0]))) return local
  }
  const online = (await searchOnline(name).catch(() => []))[0]
  if (online) return online
  for (const part of parts) {
    const local = (await searchLocal(part, lang, 1).catch(() => []))[0]
    if (local && normalize(local.name) === normalize(part)) return local
  }
  return null
}
