import { describe, expect, it } from 'vitest'
import { parseDate, parseNetworks, parsePrice, parseRegions } from '../../scripts/minfin.mjs'
import { duration, parseNum } from '../../src/lib/format'
import { decodePolyline, nearLine, splitLine } from '../../src/lib/geo'
import { brandName, networkPrice, regionPrice } from '../../src/lib/prices'
import { pairVariants, tripPoints } from '../../src/lib/routing'
import { decodeShare, encodeShare, type Shared } from '../../src/lib/share'
import { adviseStations, stationsAlong } from '../../src/lib/stations'
import { translit } from '../../src/lib/translit'

describe('посилання на розрахунок', () => {
  const shared: Shared = {
    places: [
      { name: 'Кременчук', lat: 49.0659, lng: 33.4204 },
      { name: 'вул. Соборності, 1, Полтава', lat: 49.5883, lng: 34.5514 },
    ],
    car: { consumption: 7.5, fuel: 'dp', tank: 55, level: 20 },
    price: 87.12,
    variant: 1,
    settings: { roundTrip: true, directReturn: false, people: 3, driverPays: false, wearOn: true, wearRate: 2.5, parking: 100, tolls: null, food: 400 },
  }
  it('відновлює все без втрат', () => expect(decodeShare(`#${encodeShare(shared)}`)).toEqual(shared))
  it('відкидає сміття', () => {
    expect(decodeShare('')).toBeNull()
    expect(decodeShare('#p=999,1,x&p=1,2,y')).toBeNull()
    expect(decodeShare('#p=49,33,a&p=50,34,b&c=-5&n=0&f=zzz')).toMatchObject({ car: { consumption: null, fuel: 'a95' }, settings: { people: 1 } })
  })
})

describe('геометрія', () => {
  it('розкодовує лінію', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]])
  })
  const line: [number, number][] = [[49, 33], [49, 34], [49, 35]]
  it('знаходить точки вздовж дороги', () => {
    const hits = nearLine([{ lat: 49.005, lng: 34 }, { lat: 49.5, lng: 34 }], line, 1500, 150)
    expect(hits).toHaveLength(1)
    expect(hits[0].km).toBeCloseTo(75, 0)
    expect(hits[0].offMeters).toBeCloseTo(553, -1)
  })
  it('ділить дорогу туди й назад', () => {
    const [there, back] = splitLine([[49, 33], [49, 34], [49, 33]], 0.5)
    expect(there).toEqual([[49, 33], [49, 34]])
    expect(back).toEqual([[49, 34], [49, 33]])
  })
  it('дорога назад іде через ті самі зупинки або прямо', () => {
    const [a, s, b] = [1, 2, 3].map((x) => ({ lat: x, lng: x }))
    expect(tripPoints([a, s, b], true, false)).toEqual([a, s, b, s, a])
    expect(tripPoints([a, s, b], true, true)).toEqual([a, s, b, a])
    expect(tripPoints([a, b], false, false)).toEqual([a, b])
  })
})

describe('варіанти маршруту', () => {
  const v = (distanceKm: number) => ({ legs: [{ distanceKm, durationMin: distanceKm }], path: [[1, 1], [2, 2]] as [number, number][], snapMeters: 0, service: '' })
  it('дорога назад добирається схожа за довжиною', () => {
    const pairs = pairVariants([v(325), v(298)], [v(300), v(330)])
    expect(pairs.map((r) => r.legs.map((l) => l.distanceKm))).toEqual([[325, 330], [298, 300]])
    expect(pairs[0].outboundLegs).toBe(1)
    expect(pairs[0].path).toHaveLength(3)
  })
})

describe('заправки', () => {
  const file = { updated: '', regions: ['UA-53'], brands: ['', 'АЗС ОККО', 'WOG'], items: [[49.001, 33.2, 1, 0, 5], [49.002, 33.8, 2, 0, 0], [49.001, 33.9, 1, 0, 8], [50, 33.5, 1, 0, 1]] as [number, number, number, number, number][] }
  const route = { legs: [{ distanceKm: 73, durationMin: 60 }, { distanceKm: 73, durationMin: 60 }], outboundLegs: 1, path: [[49, 33], [49, 34], [49, 33]] as [number, number][], snapMeters: 0, service: '' }
  const list = stationsAlong(file, route, 'dp')
  it('туди й назад за кілометрами', () => {
    expect(list.map((s) => [s.brand, Math.round(s.km), s.back])).toEqual([['ОККО', 15, false], ['WOG', 58, false], ['ОККО', 66, false], ['ОККО', 80, true], ['WOG', 88, true], ['ОККО', 131, true]])
    expect(list.slice(0, 3).map((s) => s.hasFuel)).toEqual([true, null, false])
  })
  it('радить останні перед потрібним кілометром', () => {
    expect(adviseStations(list, 70).map((s) => Math.round(s.km))).toEqual([15, 58])
    expect(adviseStations(list, 5)).toEqual([])
  })
})

describe('ціни', () => {
  const data = { source: { name: '', url: '' }, date: '2026-12-25', regions: { 'UA-53': { a95: 74.46 }, 'UA-32': { a95: 74.1 }, 'UA-14': { gas: 79.9 } }, networks: { 'UA-53': { ОККО: { a95: 74.9 } } } }
  it('область, Київ і середня по Україні', () => {
    expect(regionPrice(data, 'UA-53', 'a95')).toEqual({ price: 74.46, national: false })
    expect(regionPrice(data, 'UA-30', 'a95')).toEqual({ price: 74.1, national: false })
    expect(regionPrice(data, 'UA-14', 'a95')).toEqual({ price: 74.28, national: true })
    expect(regionPrice(data, undefined, 'dp')).toBeNull()
  })
  it('мережі впізнаються за різними написаннями', () => {
    expect(['OKKO', 'АЗК «ОККО»', 'окко'].map(brandName)).toEqual(['ОККО', 'ОККО', 'ОККО'])
    expect(['АЗС', 'Газова заправка', 'Газ', 'АЗС Маяк'].map(brandName)).toEqual(['', '', '', 'Маяк'])
    expect(networkPrice(data, 'UA-53', brandName('OKKO'), 'a95')).toBe(74.9)
    expect(networkPrice(data, 'UA-53', 'WOG', 'a95')).toBeNull()
  })
})

describe('розбір сторінки Мінфіну', () => {
  const html = `<h1>Ціни на 25.12.2026</h1><table><tr><th>Область</th><th>А&nbsp;95+</th><th>А 95</th><th>А 92</th><th>ДП</th><th>Газ</th></tr>
  <tr><td><a href="#">Полтавська</a></td><td>77,36</td><td><big>74</big>,46</td><td>72,20</td><td>87,12</td><td>54,57</td></tr>
  <tr><td>Дніпропетров&shy;ська</td><td>77,39</td><td>73,91</td><td></td><td>86,29</td><td></td></tr>
  <tr><td>Донецька обл.</td><td>84,40</td><td></td><td>-</td><td></td><td>79,90</td></tr></table>`
  it('області', () => {
    expect(parseRegions(html)).toEqual({ 'UA-53': { a95p: 77.36, a95: 74.46, a92: 72.2, dp: 87.12, gas: 54.57 }, 'UA-12': { a95p: 77.39, a95: 73.91, dp: 86.29 }, 'UA-14': { a95p: 84.4, gas: 79.9 } })
    expect(parseDate(html)).toBe('2026-12-25')
  })
  it('мережі', () => {
    const detail = `<table><tr><th>Оператор</th><th></th><th>А 95+</th><th>А 95</th><th>А 92</th><th>ДП</th><th>Газ</th></tr>
    <tr><td colspan="7">Полтавська обл.</td></tr><tr><td>ОККО</td><td></td><td>77,90</td><td>74,90</td><td></td><td>87,90</td><td>54,90</td></tr></table>`
    expect(parseNetworks(detail)).toEqual({ 'UA-53': { ОККО: { a95p: 77.9, a95: 74.9, dp: 87.9, gas: 54.9 } } })
  })
  it('неправдоподібні числа відкидає', () => expect(['7,49', '999,00', 'н/д', '74.5'].map(parsePrice)).toEqual([null, null, null, 74.5]))
})

describe('дрібниці', () => {
  it('транслітерація', () => {
    expect(['Кременчук', 'Згорани', 'Єнакієве', 'Знам’янка', 'Білгород-Дністровський', 'Ялта'].map(translit)).toEqual(['Kremenchuk', 'Zghorany', 'Yenakiieve', 'Znamianka', 'Bilhorod-Dnistrovskyi', 'Yalta'])
  })
  it('числа й час', () => {
    expect(['7,5', '7.5', ' 1 200 ', '', 'abc', '-3', '7,'].map(parseNum)).toEqual([7.5, 7.5, 1200, null, null, null, 7])
    expect(duration(125, 'uk')).toBe('2\u00a0год 5\u00a0хв')
    expect(duration(60, 'en')).toBe('1\u00a0h')
  })
})
