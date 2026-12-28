import type { Dict } from '../i18n'
import { num } from './format'
import { translit } from './translit'
import type { Car, Fuel, Lang } from './types'

/** [об'єм двигуна, пальне (p бензин, h гібрид, d дизель), к. с. від, к. с. до, л/100 км, бак у літрах] */
export type Engine = [number, 'p' | 'h' | 'd', number, number, number, number]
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

export function generationLabel([, , name, from, to]: Generation, t: Dict): string {
  const years = to ? `${from}–${to}` : t.since(from)
  return name ? `${years}, ${name}` : years
}

export const engineLabel = ([litres, kind, from, to]: Engine, t: Dict, lang: Lang) =>
  `${num(litres, lang, 1, true)} ${t.engineKinds[kind]}, ${from === to ? from : `${from}–${to}`} ${t.hp}`

/** Що змінити в авто після вибору з бази. */
export function applyEngine(car: Car, name: string, [, kind, , , consumption, tank]: Engine): Partial<Car> {
  const petrol: Fuel = car.fuel === 'a95p' || car.fuel === 'a92' ? car.fuel : 'a95'
  return {
    name,
    consumption,
    passport: consumption,
    tank,
    fuel: kind === 'd' ? 'dp' : petrol,
    // Залишок від іншого авто може не вміститися в новий бак.
    level: car.level !== null && car.level > tank ? null : car.level,
  }
}

/** Паспортна витрата з надбавкою 15%. */
export const realistic = (consumption: number) => Math.round(consumption * 11.5) / 10
