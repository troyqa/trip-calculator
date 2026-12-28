// Розбір сторінок index.minfin.com.ua з цінами на пальне. Лише чисті функції, щоб їх можна було тестувати.

export const FUELS = ['a95p', 'a95', 'a92', 'dp', 'gas']

/** Назва області на Мінфіні (без «обл.») -> код ISO 3166-2. */
export const REGION_BY_NAME = {
  Вінницька: 'UA-05', Волинська: 'UA-07', Дніпропетровська: 'UA-12', Донецька: 'UA-14',
  Житомирська: 'UA-18', Закарпатська: 'UA-21', Запорізька: 'UA-23', 'Івано-Франківська': 'UA-26',
  Київська: 'UA-32', Кіровоградська: 'UA-35', Луганська: 'UA-09', Львівська: 'UA-46',
  Миколаївська: 'UA-48', Одеська: 'UA-51', Полтавська: 'UA-53', Рівненська: 'UA-56',
  Сумська: 'UA-59', Тернопільська: 'UA-61', Харківська: 'UA-63', Херсонська: 'UA-65',
  Хмельницька: 'UA-68', Черкаська: 'UA-71', Чернігівська: 'UA-74', Чернівецька: 'UA-77',
}

const ENTITIES = { nbsp: ' ', amp: '&', quot: '"', laquo: '«', raquo: '»', ndash: '–', mdash: '—', '#39': "'", '#039': "'" }

export function cellText(html) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&([a-z]+|#\d+);/gi, (m, e) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim()
}

/** Усі рядки таблиць як масиви тексту клітинок, colspan розгорнуто. */
export function tableRows(html) {
  const rows = []
  for (const [, body] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr>|<tr\b)/gi)) {
    const cells = []
    for (const [, attrs, inner] of body.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)) {
      const span = Number(/colspan\s*=\s*["']?(\d+)/i.exec(attrs)?.[1] ?? 1)
      cells.push(cellText(inner))
      for (let i = 1; i < span; i++) cells.push('')
    }
    if (cells.length) rows.push(cells)
  }
  return rows
}

export function parsePrice(text) {
  const m = /^(\d{2,3})[.,](\d{1,2})$/.exec(text.replace(/\s/g, ''))
  if (!m) return null
  const value = Number(`${m[1]}.${m[2]}`)
  return value >= 15 && value <= 300 ? value : null
}

function fuelOf(header) {
  const h = header.replace(/[\s-]/g, '').toUpperCase().replace(/A/g, 'А')
  if (/^А95(\+|ПРЕМ)/.test(h)) return 'a95p'
  if (/^А95/.test(h)) return 'a95'
  if (/^А92/.test(h)) return 'a92'
  if (/^(ДП|ДИЗ)/.test(h)) return 'dp'
  if (/^ГАЗ/.test(h)) return 'gas'
  return null
}

function headerColumns(cells) {
  const cols = {}
  cells.forEach((c, i) => {
    const f = fuelOf(c)
    if (f && !(f in cols)) cols[f] = i
  })
  return Object.keys(cols).length >= 4 ? cols : null
}

// Довгі назви на сторінці розбито м'якими переносами чи дефісами, тож порівнюємо лише літери.
const lettersOnly = (s) => s.replace(/&shy;/gi, '').replace(/[^а-яіїєґ]/gi, '').toLowerCase()
const REGION_BY_LETTERS = Object.fromEntries(Object.entries(REGION_BY_NAME).map(([n, code]) => [lettersOnly(n), code]))

function regionOf(text) {
  return REGION_BY_LETTERS[lettersOnly(text.replace(/обл(\.|асть)?\s*$/i, ''))] ?? null
}

function pricesFrom(cells, cols) {
  const out = {}
  for (const f of FUELS) {
    const p = cols[f] === undefined ? null : parsePrice(cells[cols[f]] ?? '')
    if (p !== null) out[f] = p
  }
  return out
}

/** Середні ціни за областями: { 'UA-53': { a95: 74.46, ... } } */
export function parseRegions(html) {
  const out = {}
  let cols = null
  for (const cells of tableRows(html)) {
    const header = headerColumns(cells)
    if (header) { cols = header; continue }
    const code = cols && regionOf(cells[0])
    if (!code) continue
    const prices = pricesFrom(cells, cols)
    if (Object.keys(prices).length) out[code] = prices
  }
  return out
}

/** Ціни мереж за областями: { 'UA-53': { 'ОККО': { a95: 74.9, ... } } } */
export function parseNetworks(html) {
  const out = {}
  let cols = null
  let region = null
  for (const cells of tableRows(html)) {
    const header = headerColumns(cells)
    if (header) { cols = header; continue }
    if (!cols) continue
    const code = regionOf(cells[0])
    if (code) { region = code; continue }
    if (!region || !cells[0]) continue
    const prices = pricesFrom(cells, cols)
    if (Object.keys(prices).length) (out[region] ??= {})[cells[0]] = prices
  }
  return out
}

/** Дата цін зі сторінки, YYYY-MM-DD. */
export function parseDate(html) {
  const m = /(\d{2})\.(\d{2})\.(20\d{2})/.exec(cellText(html))
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}
