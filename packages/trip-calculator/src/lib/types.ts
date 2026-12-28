export type Lang = 'uk' | 'en'
export type Fuel = 'a95' | 'a95p' | 'a92' | 'dp' | 'gas'
export const FUELS: Fuel[] = ['a95', 'a95p', 'a92', 'dp', 'gas']

export interface LatLng {
  lat: number
  lng: number
}

export interface Place extends LatLng {
  name: string
  /** Код області ISO 3166-2, якщо відомий. */
  region?: string
}

/** Рядок маршруту: place === null, доки користувач нічого не вибрав. */
export interface Stop {
  id: string
  place: Place | null
}

export interface Car {
  id: string
  name: string
  consumption: number | null
  fuel: Fuel
  tank: number | null
  level: number | null
  /** Витрата, підставлена з бази авто. */
  passport?: number
}

export interface Settings {
  roundTrip: boolean
  directReturn: boolean
  people: number
  driverPays: boolean
  wearOn: boolean
  wearRate: number | null
  parking: number | null
  tolls: number | null
  food: number | null
  /** Локальний час виїзду YYYY-MM-DDTHH:mm; порожній рядок означає «зараз». */
  departure: string
  curfewFrom: string
  curfewTo: string
  /** Область для ціни; null означає «за точкою А». */
  priceRegion: string | null
  manualPrice: Partial<Record<Fuel, number>>
}

export interface Leg {
  distanceKm: number
  durationMin: number
}

export interface Route {
  /** Відрізки туди, потім назад. */
  legs: Leg[]
  outboundLegs: number
  /** Геометрія всього шляху [lat, lng]. */
  path: [number, number][]
  /** Найбільша відстань від вибраної точки до дороги, м. */
  snapMeters: number
  service: string
}

let counter = 0
export const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}`
