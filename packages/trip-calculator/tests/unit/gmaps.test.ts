import { describe, expect, it } from 'vitest'
import { exportLinks, parseGoogleMaps } from '../../src/lib/gmaps'

const points = (text: string) => {
  const r = parseGoogleMaps(text)
  return r.kind === 'points' ? r.points : r.kind
}
const P = (i: number) => ({ lat: 49 + i / 100, lng: 33 })

describe('експорт у Google Maps', () => {
  it('передає всі точки', () => {
    const [url] = exportLinks([P(0), P(1), P(2)])
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=49.00000,33.00000&destination=49.02000,33.00000&waypoints=49.01000,33.00000&travelmode=driving')
  })
  it('ділить довгий маршрут на частини зі спільною точкою', () => {
    const all = Array.from({ length: 12 }, (_, i) => P(i))
    const links = exportLinks(all)
    expect(links).toHaveLength(2)
    expect(points(links[0])).toHaveLength(11)
    expect(points(links[1])).toEqual([P(10), P(11)])
    expect(exportLinks(all.slice(0, 11))).toHaveLength(1)
    expect(exportLinks(all.slice(0, 5), 3)).toHaveLength(1)
    expect(exportLinks(all.slice(0, 6), 3)).toHaveLength(2)
  })
  it('імпорт читає власний експорт', () => {
    expect(points(exportLinks([P(0), P(1), P(2), P(3)])[0])).toEqual([P(0), P(1), P(2), P(3)])
  })
})

describe('імпорт із Google Maps', () => {
  it('повне посилання з координатами в data', () => {
    const url =
      'https://www.google.com/maps/dir/%D0%9A%D1%80%D0%B5%D0%BC%D0%B5%D0%BD%D1%87%D1%83%D0%BA,+%D0%9F%D0%BE%D0%BB%D1%82%D0%B0%D0%B2%D1%81%D1%8C%D0%BA%D0%B0+%D0%BE%D0%B1%D0%BB%D0%B0%D1%81%D1%82%D1%8C/Poltava/49.99,36.23/@49.5,34.1,8z/data=!3m1!4b1!4m18!4m17!1m5!1m1!1s0x40d7:0x1!2m2!1d33.4204!2d49.0659!1m5!1m1!1s0x40d8:0x2!2m2!1d34.5514!2d49.5883!1m0!3e0?entry=ttu'
    expect(points(url)).toEqual([
      { name: 'Кременчук, Полтавська область', lat: 49.0659, lng: 33.4204 },
      { name: 'Poltava', lat: 49.5883, lng: 34.5514 },
      { lat: 49.99, lng: 36.23 },
    ])
  })
  it('перетягнута лінія маршруту не стає зупинкою', () => {
    const url = 'https://www.google.com/maps/dir/A/B/data=!4m19!4m18!1m10!1m1!1s0x1!2m2!1d30.5!2d50.4!3m4!1m2!1d27.1!2d50.2!3s0x9!1m5!1m1!1s0x2!2m2!1d24!2d49.8!3e0'
    expect(points(url)).toEqual([
      { name: 'A', lat: 50.4, lng: 30.5 },
      { name: 'B', lat: 49.8, lng: 24 },
    ])
  })
  it('назви без координат лишаються назвами', () => {
    expect(points('https://www.google.com/maps/dir/Київ/Львів/')).toEqual([{ name: 'Київ' }, { name: 'Львів' }])
  })
  it('порожній початок («моє місце») пропускається', () => {
    expect(points('https://www.google.com/maps/dir//Львів/@49.8,24,12z')).toEqual([{ name: 'Львів' }])
  })
  it('місце, пошук, координати й старі посилання', () => {
    expect(points('https://www.google.com/maps/place/Lviv/@49.83,23.9,11z/data=!3m1!4b1!4m6!3m5!1s0x4!8m2!3d49.8397!4d24.0297!16zL20')).toEqual([{ name: 'Lviv', lat: 49.8397, lng: 24.0297 }])
    expect(points('https://maps.google.com/?q=49.07,33.42')).toEqual([{ lat: 49.07, lng: 33.42 }])
    expect(points('https://www.google.com/maps/search/?api=1&query=Умань')).toEqual([{ name: 'Умань' }])
    expect(points('https://maps.google.com/maps?saddr=Київ&daddr=Умань+to:Одеса')).toEqual([{ name: 'Київ' }, { name: 'Умань' }, { name: 'Одеса' }])
    expect(points('https://www.google.com.ua/maps/@48.7,30.2,15z')).toEqual([{ lat: 48.7, lng: 30.2 }])
  })
  it('посилання серед іншого тексту', () => {
    expect(points('Дивись маршрут: google.com/maps/dir/Київ/Умань/ їдемо?')).toEqual([{ name: 'Київ' }, { name: 'Умань' }])
  })
  it('короткі посилання впізнає й дістає підказки з тексту', () => {
    expect(parseGoogleMaps('https://maps.app.goo.gl/AbCd123')).toEqual({ kind: 'short', hints: [] })
    expect(parseGoogleMaps('Софія Київська\nВолодимирська вулиця, 24, Київ\nhttps://maps.app.goo.gl/AbCd')).toEqual({ kind: 'short', hints: [{ name: 'Володимирська вулиця, 24, Київ' }] })
    expect(parseGoogleMaps('Від Київ до Умань\nhttps://maps.app.goo.gl/x')).toEqual({ kind: 'short', hints: [{ name: 'Київ' }, { name: 'Умань' }] })
  })
  it('чужі адреси не чіпає', () => {
    expect(points('https://example.com/maps/dir/A/B')).toBe('none')
    expect(points('Кременчук')).toBe('none')
    expect(points('https://evil.com/?u=https://notgoogle.com/maps/dir/A/B')).toBe('none')
  })
})
