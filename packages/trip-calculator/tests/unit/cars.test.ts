import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dicts } from '../../src/i18n'
import { applyEngine, carTitle, engineLabel, generationLabel, realistic, type Generation } from '../../src/lib/cars'
import type { Car } from '../../src/lib/types'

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
      for (const [litres, kind, hp1, hp2, consumption, tank] of engines) {
        expect('phd', id).toContain(kind)
        expect(litres >= 0.6 && litres <= 6.5, id).toBe(true)
        expect(hp1 >= 35 && hp2 >= hp1 && hp2 <= 500, id).toBe(true)
        expect(consumption >= 2.9 && consumption <= 17, `${id} ${consumption}`).toBe(true)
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

  it('дизель перемикає пальне, бензин лишає вибраний сорт', () => {
    expect(applyEngine(mine, 'X', [2, 'd', 140, 140, 5.8, 70])).toEqual({ name: 'X', consumption: 5.8, passport: 5.8, tank: 70, fuel: 'dp', level: null })
    expect(applyEngine({ ...mine, fuel: 'a95p' }, 'X', [2, 'p', 140, 140, 8, 60]).fuel).toBe('a95p')
    expect(applyEngine({ ...mine, fuel: 'dp' }, 'X', [2, 'h', 140, 140, 4, 60]).fuel).toBe('a95')
  })

  it('залишок у баку зберігається, якщо вміщається', () => {
    expect(applyEngine({ ...mine, level: 40 }, 'X', [2, 'p', 140, 140, 8, 60]).level).toBe(40)
    expect(applyEngine({ ...mine, level: 65 }, 'X', [2, 'p', 140, 140, 8, 60]).level).toBeNull()
  })

  it('підписи двома мовами', () => {
    const g: Generation = ['ЗАЗ', 'Славута', '', 1999, null, []]
    expect(carTitle(g, 'en')).toBe('ZAZ Slavuta')
    expect(generationLabel(g, dicts.uk)).toBe('з 1999')
    expect(engineLabel([1.6, 'p', 102, 115, 7.7, 70], dicts.uk, 'uk')).toBe('1,6 бензин, 102–115 к. с.')
    expect(engineLabel([2, 'd', 140, 140, 5.8, 70], dicts.en, 'en')).toBe('2.0 diesel, 140 hp')
    expect(realistic(7.7)).toBe(8.9)
  })
})
