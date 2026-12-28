import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dicts } from '../../src/i18n'
import { applyEngine, carTitle, engineLabel, generationLabel, isOutdated, type Generation } from '../../src/lib/cars'
import type { Car, Engine } from '../../src/lib/types'

const cars = (JSON.parse(readFileSync('public/data/cars.json', 'utf8')) as { cars: Generation[] }).cars
const mine: Car = { id: '1', name: '', consumption: null, fuel: 'a95', tank: null, level: null }

describe('база авто', () => {
  it('усі рядки мають правдоподібні числа', () => {
    expect(cars.length).toBeGreaterThan(300)
    for (const g of cars) {
      const id = g.slice(0, 5).join(' ')
      const [brand, model, , from, to, engines] = g
      expect(brand && model && engines.length, id).toBeTruthy()
      expect(from, id).toBeGreaterThan(1960)
      if (to) expect(to, id).toBeGreaterThanOrEqual(from)
      for (const [litres, kind, hp1, hp2, consumption, tank, official] of engines) {
        expect('phd', id).toContain(kind)
        expect(litres >= 0.6 && litres <= 6.5, id).toBe(true)
        expect(hp1 >= 35 && hp2 >= hp1 && hp2 <= 500, id).toBe(true)
        expect(consumption >= (kind === 'p' ? 5 : 3.5) && consumption <= 17, `${id} ${consumption}`).toBe(true)
        // Оцінка не нижча за паспорт і не відривається від нього більш ніж наполовину.
        expect(official >= 3 && consumption >= official && consumption <= official * 1.5, `${id} ${official} ${consumption}`).toBe(true)
        expect(tank >= 30 && tank <= 100, `${id} ${tank}`).toBe(true)
      }
    }
  })

  it('покоління й двигуни не повторюються', () => {
    const gens = cars.map((g) => g.slice(0, 4).join('|'))
    expect(new Set(gens).size).toBe(gens.length)
    for (const g of cars) {
      const labels = g[5].map((e) => engineLabel(e, dicts.uk, 'uk'))
      expect(new Set(labels).size, g.slice(0, 3).join(' ')).toBe(labels.length)
    }
  })

  it('бензинова Octavia A5 не показує менше 6 л', () => {
    const a5 = cars.filter((g) => g[1] === 'Octavia' && g[2].startsWith('A5')).flatMap((g) => g[5].filter((e) => e[1] === 'p'))
    expect(a5.length).toBeGreaterThan(6)
    for (const e of a5) expect(e[4], String(e)).toBeGreaterThan(6)
  })

  const passat: Generation = ['Volkswagen', 'Passat', 'B6', 2005, 2010, []]
  const diesel: Engine = [2, 'd', 140, 140, 6.9, 70, 6.2]
  const petrol: Engine = [2, 'p', 140, 140, 8.6, 60, 8]

  it('дизель перемикає пальне, бензин лишає вибраний сорт', () => {
    expect(applyEngine(mine, 'X', passat, diesel)).toEqual({
      name: 'X', consumption: 6.9, tank: 70, fuel: 'dp', level: null, passport: undefined,
      base: { generation: 'B6', from: 2005, to: 2010, engine: diesel },
    })
    expect(applyEngine({ ...mine, fuel: 'a95p' }, 'X', passat, petrol).fuel).toBe('a95p')
    expect(applyEngine({ ...mine, fuel: 'dp' }, 'X', passat, petrol).fuel).toBe('a95')
  })

  it('залишок у баку зберігається, якщо вміщається', () => {
    expect(applyEngine({ ...mine, level: 40 }, 'X', passat, petrol).level).toBe(40)
    expect(applyEngine({ ...mine, level: 65 }, 'X', passat, petrol).level).toBeNull()
  })

  it('старе паспортне число помічається, вписане людиною ні', () => {
    expect(isOutdated({ ...mine, passport: 4.2, consumption: 4.2 })).toBe(true)
    expect(isOutdated({ ...mine, passport: 4.2, consumption: 4.8 })).toBe(true)
    expect(isOutdated({ ...mine, passport: 4.2, consumption: 7 })).toBe(false)
    expect(isOutdated({ ...mine, consumption: 7 })).toBe(false)
  })

  it('підписи двома мовами', () => {
    expect(carTitle(['ЗАЗ', 'Славута', '', 1999, null, []], 'en')).toBe('ZAZ Slavuta')
    expect(generationLabel('', 1999, null, dicts.uk)).toBe('з 1999')
    expect(generationLabel('A5+', 2008, 2013, dicts.uk)).toBe('A5 рестайлінг, 2008–2013')
    expect(generationLabel('I+ (USA)', 2008, 2013, dicts.en)).toBe('I (USA) facelift, 2008–2013')
    expect(engineLabel([1.6, 'p', 102, 115, 8.3, 55, 7.5], dicts.uk, 'uk')).toBe('1,6 бензин, 102–115\u00a0к.\u00a0с.')
    expect(engineLabel(diesel, dicts.en, 'en')).toBe('2.0 diesel, 140\u00a0hp')
  })
})
