/** Частка бака, яку не чіпаємо, коли рахуємо дозаправку. */
export const RESERVE = 0.1

export interface CostInput {
  distanceKm: number
  consumption: number
  price: number
  /** Людей в авто разом із водієм. */
  people: number
  driverPays: boolean
  /** Амортизація, ₴ за км; 0, якщо вимкнено. */
  wearRate: number
  extras: number
}

export interface CostResult {
  litres: number
  fuel: number
  wear: number
  extras: number
  total: number
  payers: number
  perPerson: number
  perKm: number
}

export function calcCost(i: CostInput): CostResult {
  const litres = (i.distanceKm * i.consumption) / 100
  const fuel = litres * i.price
  const wear = i.distanceKm * i.wearRate
  const total = fuel + wear + i.extras
  const payers = Math.max(1, i.driverPays ? i.people : i.people - 1)
  return {
    litres,
    fuel,
    wear,
    extras: i.extras,
    total,
    payers,
    perPerson: total / payers,
    perKm: i.distanceKm > 0 ? total / i.distanceKm : 0,
  }
}

export interface RefuelInput {
  distanceKm: number
  consumption: number
  tank: number
  level: number
}

export interface RefuelResult {
  enough: boolean
  /** Скільки літрів купити в дорозі, щоб доїхати із запасом. */
  buyLitres: number
  /** Кілометри, до яких треба заправитися. Перший за тим, що в баку, далі за повним баком. */
  stopsKm: number[]
  /** Залишок у кінці без дозаправки, якщо пального вистачає. */
  leftLitres: number
}

export function calcRefuel({ distanceKm, consumption, tank, level }: RefuelInput): RefuelResult {
  const have = Math.min(level, tank)
  const reserve = tank * RESERVE
  const need = (distanceKm * consumption) / 100
  const perKm = consumption / 100
  if (have - need >= reserve - 1e-9) return { enough: true, buyLitres: 0, stopsKm: [], leftLitres: have - need }

  const stopsKm: number[] = []
  let km = Math.max(0, (have - reserve) / perKm)
  const fullRange = (tank - reserve) / perKm
  while (km < distanceKm - 1e-9 && stopsKm.length < 50) {
    stopsKm.push(km)
    km += fullRange
  }
  return { enough: false, buyLitres: need + reserve - have, stopsKm, leftLitres: 0 }
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Чи потрапляє поїздка (виїзд + тривалість) у комендантську годину. */
export function hitsCurfew(departure: Date, durationMin: number, from: string, to: string): boolean {
  if (!/^\d\d:\d\d$/.test(from) || !/^\d\d:\d\d$/.test(to)) return false
  const a = toMin(from)
  const b = toMin(to)
  if (a === b) return false
  const length = (b - a + 1440) % 1440
  const start = departure.getHours() * 60 + departure.getMinutes()
  const end = start + durationMin
  for (let s = a - 1440; s < end; s += 1440) if (s + length > start && s < end) return true
  return false
}
