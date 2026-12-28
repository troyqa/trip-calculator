import { describe, expect, it } from 'vitest'
import { calcCost, calcRefuel, hitsCurfew } from '../../src/lib/calc'

describe('вартість', () => {
  it('збігається з ручним розрахунком', () => {
    // 500 км, 8 л/100, 75 ₴/л: 40 л, 3000 ₴. Амортизація 2 ₴/км: 1000 ₴. Стоянка 200 ₴. Разом 4200 ₴.
    const r = calcCost({ distanceKm: 500, consumption: 8, price: 75, people: 4, driverPays: true, wearRate: 2, extras: 200 })
    expect(r).toEqual({ litres: 40, fuel: 3000, wear: 1000, extras: 200, total: 4200, payers: 4, perPerson: 1050, perKm: 8.4 })
  })
  it('водій може не платити', () => {
    const base = { distanceKm: 100, consumption: 10, price: 60, wearRate: 0, extras: 0 }
    expect(calcCost({ ...base, people: 4, driverPays: false }).perPerson).toBe(200)
    expect(calcCost({ ...base, people: 1, driverPays: false }).perPerson).toBe(600)
  })
  it('нульова відстань не ділить на нуль', () => {
    expect(calcCost({ distanceKm: 0, consumption: 7, price: 70, people: 2, driverPays: true, wearRate: 0, extras: 0 }).perKm).toBe(0)
  })
})

describe('дозаправка', () => {
  it('пального вистачає з резервом', () => {
    // Потрібно 21 л, резерв 5 л, у баку 26 л.
    expect(calcRefuel({ distanceKm: 300, consumption: 7, tank: 50, level: 26 })).toMatchObject({ enough: true, buyLitres: 0, stopsKm: [] })
  })
  it('рахує, скільки долити й де', () => {
    // 600 км × 8 л = 48 л. У баку 25 л, резерв 5 л. Долити 48 + 5 − 25 = 28 л до 20 / 0,08 = 250 км.
    const r = calcRefuel({ distanceKm: 600, consumption: 8, tank: 50, level: 25 })
    expect(r.enough).toBe(false)
    expect(r.buyLitres).toBeCloseTo(28)
    expect(r.stopsKm).toHaveLength(1)
    expect(r.stopsKm[0]).toBeCloseTo(250)
  })
  it('далека дорога потребує кількох зупинок', () => {
    // Повний бак із резервом: 45 / 0,1 = 450 км.
    const r = calcRefuel({ distanceKm: 1200, consumption: 10, tank: 50, level: 50 })
    expect(r.stopsKm.map(Math.round)).toEqual([450, 900])
    expect(r.buyLitres).toBeCloseTo(75)
  })
  it('майже порожній бак: заправитися одразу', () => {
    expect(calcRefuel({ distanceKm: 100, consumption: 7, tank: 50, level: 3 }).stopsKm[0]).toBe(0)
  })
})

describe('комендантська година', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 28, h, m)
  it('через північ', () => {
    expect(hitsCurfew(at(20), 3 * 60, '00:00', '05:00')).toBe(false)
    expect(hitsCurfew(at(20), 5 * 60, '00:00', '05:00')).toBe(true)
    expect(hitsCurfew(at(20), 3 * 60, '22:00', '05:00')).toBe(true)
    expect(hitsCurfew(at(3), 60, '23:00', '05:00')).toBe(true)
    expect(hitsCurfew(at(5), 60, '00:00', '05:00')).toBe(false)
    expect(hitsCurfew(at(8), 20 * 60, '00:00', '05:00')).toBe(true)
  })
  it('вимкнена, якщо години однакові або порожні', () => {
    expect(hitsCurfew(at(2), 60, '00:00', '00:00')).toBe(false)
    expect(hitsCurfew(at(2), 60, '', '05:00')).toBe(false)
  })
})
