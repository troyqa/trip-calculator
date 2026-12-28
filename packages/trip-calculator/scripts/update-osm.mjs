// Оновлює списки населених пунктів і заправок України з OpenStreetMap через Overpass API.
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const DATA = new URL('../public/data/', import.meta.url)
await mkdir(DATA, { recursive: true })
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const REGIONS = ['UA-05', 'UA-07', 'UA-09', 'UA-12', 'UA-14', 'UA-18', 'UA-21', 'UA-23', 'UA-26', 'UA-30', 'UA-32', 'UA-35', 'UA-40', 'UA-43', 'UA-46', 'UA-48', 'UA-51', 'UA-53', 'UA-56', 'UA-59', 'UA-61', 'UA-63', 'UA-65', 'UA-68', 'UA-71', 'UA-74', 'UA-77']
const KINDS = { city: 0, town: 1, village: 2 }
const round = (n) => Math.round(n * 1e4) / 1e4
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function overpass(query) {
  let last
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = SERVERS[attempt % SERVERS.length]
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'trip-calculator-data-updater (monthly, open source)' }, signal: AbortSignal.timeout(240_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (json.remark && /error/i.test(json.remark)) throw new Error(json.remark)
      return json.elements
    } catch (e) {
      last = `${url}: ${e.message}`
      console.warn(last)
      await sleep(10_000 * (attempt + 1))
    }
  }
  throw new Error(last)
}

async function save(name, next, count, min) {
  const file = new URL(name, DATA)
  const old = JSON.parse(await readFile(file, 'utf8').catch(() => 'null'))
  const oldCount = old?.items?.length ?? 0
  if (count < min || count < oldCount * 0.7) throw new Error(`${name}: підозріло мало записів (${count}, було ${oldCount})`)
  await writeFile(file, JSON.stringify(next) + '\n')
  console.log(`${name}: ${count}`)
}

const updated = new Date().toISOString().slice(0, 10)

// Населені пункти: [назва, широта, довгота, тип, область, населення, стара назва?]
const places = []
const seen = new Set()
for (const [r, code] of REGIONS.entries()) {
  const elements = await overpass(`[out:json][timeout:180];area["ISO3166-2"="${code}"]->.a;node(area.a)[place~"^(city|town|village)$"][name];out;`)
  console.log(code, elements.length)
  for (const { id, lat, lon, tags } of elements) {
    if (seen.has(id)) continue
    seen.add(id)
    const row = [tags['name:uk'] ?? tags.name, round(lat), round(lon), KINDS[tags.place], r, Number.parseInt(tags.population, 10) || 0]
    const old = tags['old_name:uk'] ?? tags.old_name
    if (old && row[3] < 2) row.push(old)
    places.push(row)
  }
  await sleep(8000)
}
places.sort((a, b) => a[3] - b[3] || b[5] - a[5] || a[0].localeCompare(b[0], 'uk'))
await save('places.json', { updated, regions: REGIONS, items: places }, places.length, 10_000)

// Найближчий населений пункт визначає область заправки.
const grid = new Map()
for (const p of places) {
  const key = `${Math.floor(p[1] * 5)}:${Math.floor(p[2] * 5)}`
  if (!grid.has(key)) grid.set(key, [])
  grid.get(key).push(p)
}
function regionAt(lat, lon) {
  let best = -1
  let bestD = Infinity
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    for (const p of grid.get(`${Math.floor(lat * 5) + y}:${Math.floor(lon * 5) + x}`) ?? []) {
      const d = (p[1] - lat) ** 2 + ((p[2] - lon) * 0.65) ** 2
      if (d < bestD) { bestD = d; best = p[4] }
    }
  }
  return best
}

// Заправки: [широта, довгота, бренд, область, прапорці]. Прапорці: 1 А-95, 2 А-92, 4 дизель, 8 газ, 16 цілодобово.
const raw = await overpass('[out:json][timeout:240];area["ISO3166-1"="UA"][admin_level=2]->.a;nwr(area.a)[amenity=fuel];out center tags;')
const brands = ['']
const brandIndex = new Map([['', 0]])
const stations = []
for (const el of raw) {
  const lat = el.lat ?? el.center?.lat
  const lon = el.lon ?? el.center?.lon
  const t = el.tags ?? {}
  if (lat === undefined || t.access === 'private' || t.disused === 'yes' || t.abandoned === 'yes') continue
  const brand = (t.brand ?? t['name:uk'] ?? t.name ?? t.operator ?? '').trim().slice(0, 40)
  if (!brandIndex.has(brand)) { brandIndex.set(brand, brands.length); brands.push(brand) }
  const yes = (k) => t[`fuel:${k}`] === 'yes'
  const flags = (yes('octane_95') || yes('octane_98') || yes('octane_100') ? 1 : 0) | (yes('octane_92') ? 2 : 0) | (yes('diesel') ? 4 : 0) | (yes('lpg') ? 8 : 0) | (t.opening_hours === '24/7' ? 16 : 0)
  stations.push([round(lat), round(lon), brandIndex.get(brand), regionAt(lat, lon), flags])
}
stations.sort((a, b) => a[0] - b[0] || a[1] - b[1])
await save('stations.json', { updated, regions: REGIONS, brands, items: stations }, stations.length, 3000)
