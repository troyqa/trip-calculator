// Оновлює public/data/prices.json. Якщо сторінка недоступна або змінилася, старий файл лишається як є.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { parseDate, parseNetworks, parseRegions } from './minfin.mjs'

const FILE = new URL('../public/data/prices.json', import.meta.url)
await mkdir(new URL('.', FILE), { recursive: true })
const BASE = 'https://index.minfin.com.ua/ua/markets/fuel/'

async function page(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'trip-calculator-price-updater (daily, open source)', 'Accept-Language': 'uk' }, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${e.message}`)
      await new Promise((r) => setTimeout(r, attempt * 5000))
    }
  }
}

try {
  const regionsHtml = await page(`${BASE}reg/`)
  const regions = parseRegions(regionsHtml)
  const date = parseDate(regionsHtml)
  const count = Object.values(regions).filter((r) => r.a95 && r.dp).length
  if (count < 18 || !date) throw new Error(`Неочікувана сторінка: областей ${count}, дата ${date}, рядків ${(regionsHtml.match(/<tr/gi) ?? []).length}`)

  const previous = JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'))
  let networks = previous.networks ?? {}
  try {
    const parsed = parseNetworks(await page(`${BASE}detail/`))
    if (Object.keys(parsed).length >= 15) networks = parsed
    else console.warn('::warning::Ціни мереж не розібрано, лишаю попередні')
  } catch (e) {
    console.warn(`::warning::${e.message}`)
  }

  const next = { source: { name: 'Мінфін', url: BASE }, date, regions, networks }
  await writeFile(FILE, JSON.stringify(next) + '\n')
  console.log(`Ціни за ${date}: областей ${Object.keys(regions).length}, з мережами ${Object.keys(networks).length}`)
} catch (e) {
  console.error(`::error::Ціни не оновлено: ${e.message}`)
  process.exitCode = 1
}
