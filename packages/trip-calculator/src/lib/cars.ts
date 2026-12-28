import type { Dict } from '../i18n'
import { num } from './format'
import { translit } from './translit'
import type { Car, Engine, Fuel, Lang } from './types'

/** [марка, модель, покоління, рік від, рік до (null: досі або невідомо), двигуни] */
export type Generation = [string, string, string, number, number | null, Engine[]]

let loading: Promise<Generation[]> | null = null
export function loadCars() {
  loading ??= fetch('./data/cars.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<{ cars: Generation[] }>
    })
    .then((f) => f.cars)
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

const local = (text: string, lang: Lang) => (lang === 'en' ? translit(text) : text)

export const carTitle = ([brand, model]: Generation, lang: Lang) => local(`${brand} ${model}`, lang)
export const modelLabel = (text: string, lang: Lang) => local(text, lang)

/** «A5+» у даних означає рестайлінг покоління A5. */
export function generationLabel(name: string, from: number, to: number | null, t: Dict): string {
  const years = to ? `${from}–${to}` : t.since(from)
  if (!name) return years
  return `${name.replace('+', '')}${name.includes('+') ? ` ${t.facelift}` : ''}, ${years}`
}

export const engineLabel = ([litres, kind, from, to]: Engine, t: Dict, lang: Lang) =>
  `${num(litres, lang, 1, true)} ${t.engineKinds[kind]}, ${from === to ? from : `${from}–${to}`}\u00a0${t.hp}`

/** Що змінити в авто після вибору з бази. */
export function applyEngine(car: Car, name: string, [, , generation, from, to]: Generation, engine: Engine): Partial<Car> {
  const [, kind, , , consumption, tank] = engine
  const petrol: Fuel = car.fuel === 'a95p' || car.fuel === 'a92' ? car.fuel : 'a95'
  return {
    name,
    consumption,
    base: { generation, from, to, engine },
    passport: undefined,
    tank,
    fuel: kind === 'd' ? 'dp' : petrol,
    // Залишок від іншого авто може не вміститися в новий бак.
    level: car.level !== null && car.level > tank ? null : car.level,
  }
}

/** Авто зі старої версії, де досі стоїть число з бази (паспортне або з +15%), а не вписане людиною. */
export const isOutdated = (car: Car) =>
  !car.base && !!car.passport && (car.consumption === car.passport || car.consumption === Math.round(car.passport * 11.5) / 10)
