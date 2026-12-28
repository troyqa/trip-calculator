import type { Page } from '@playwright/test'

function encode(points: [number, number][]): string {
  let out = ''
  let prev = [0, 0]
  for (const p of points) {
    const cur = p.map((x) => Math.round(x * 1e6))
    for (const i of [0, 1]) {
      let v = (cur[i] - prev[i]) << 1
      if (v < 0) v = ~v
      while (v >= 32) {
        out += String.fromCharCode((32 | (v & 31)) + 63)
        v >>= 5
      }
      out += String.fromCharCode(v + 63)
    }
    prev = cur
  }
  return out
}

/** Кожен відрізок: рівно 100 км і 60 хв, щоб суми легко перевірялися вручну. */
export async function mockNetwork(page: Page, options: { routing?: 'ok' | 'no-route' | 'down'; variants?: boolean } = {}) {
  const requests: string[] = []
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204 }))
  await page.route('https://photon.komoot.io/**', (r) => r.fulfill({ json: { features: [] } }))
  await page.route(/routed-car|project-osrm/, (r) => {
    requests.push(r.request().url())
    if (options.routing === 'down') return r.abort()
    if (options.routing === 'no-route') return r.fulfill({ status: 400, json: { code: 'NoRoute' } })
    const coords = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!).split(';').map((c) => c.split(',').map(Number))
    const legs = coords.slice(1).map(() => ({ distance: 100_000, duration: 3600 }))
    const geometry = encode(coords.map(([lng, lat]) => [lat, lng]))
    const routes = [{ legs, geometry }]
    if (options.variants && r.request().url().includes('alternatives')) routes.push({ legs: [{ distance: 90_000, duration: 4000 }], geometry })
    return r.fulfill({
      json: {
        code: 'Ok',
        routes,
        waypoints: coords.map(() => ({ distance: 5 })),
      },
    })
  })
  return requests
}

/** Ціни з тесту, а не з файлу, який щодня змінюється. */
export async function mockPrices(page: Page) {
  await page.route('**/data/prices.json', (r) =>
    r.fulfill({
      json: {
        source: { name: 'Мінфін', url: 'https://index.minfin.com.ua/ua/markets/fuel/' },
        date: new Date().toISOString().slice(0, 10),
        regions: { 'UA-53': { a95: 75, a95p: 78, a92: 70, dp: 80, gas: 50 }, 'UA-63': { a95: 77, dp: 82, gas: 52 } },
        networks: { 'UA-53': { ОККО: { a95: 76 } } },
      },
    }),
  )
}

export const digits = (text: string | null) => Number((text ?? '').replace(/[^\d,.]/g, '').replace(',', '.'))
