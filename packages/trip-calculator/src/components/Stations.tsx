import { useMemo, useState } from 'react'
import type { Dict } from '../i18n'
import { km, num, shortDate } from '../lib/format'
import { networkPrice, type PriceData } from '../lib/prices'
import type { Station } from '../lib/stations'
import type { Fuel, Lang } from '../lib/types'
import { Switch } from './ui'

interface Props {
  t: Dict
  lang: Lang
  all: Station[]
  visible: Station[]
  updated: string
  fuel: Fuel
  brand: string
  onBrand: (b: string) => void
  onlyFuel: boolean
  onOnlyFuel: (v: boolean) => void
  prices: PriceData | null
  onStation: (s: Station) => void
}

const FIRST = 8

export function Stations(p: Props) {
  const { t, lang, visible } = p
  const [more, setMore] = useState(false)
  const brands = useMemo(() => {
    const count = new Map<string, number>()
    for (const s of p.all) if (s.brand) count.set(s.brand, (count.get(s.brand) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [p.all])
  const list = more ? visible : visible.slice(0, FIRST)
  const fuelName = t.fuels[p.fuel]

  return (
    <section className="card stations" aria-labelledby="h-stations">
      <div className="card-head">
        <h2 id="h-stations">{t.stations}</h2>
        <span className="count" data-testid="stations-count">{visible.length}</span>
      </div>
      <div className="filters">
        <select aria-label={t.brandFilter} value={p.brand} onChange={(e) => p.onBrand(e.target.value)}>
          <option value="">{t.allBrands}</option>
          {brands.map(([b, n]) => (
            <option key={b} value={b}>{b} ({n})</option>
          ))}
        </select>
        <Switch label={t.onlyFuel(fuelName)} checked={p.onlyFuel} onChange={p.onOnlyFuel} />
      </div>
      {!visible.length && <p>{t.stationsNone}</p>}
      <ol className="station-list">
        {list.map((s) => {
          const price = networkPrice(p.prices, s.region, s.brand, p.fuel)
          return (
            <li key={`${s.lat}${s.lng}${s.back}`}>
              <button type="button" onClick={() => p.onStation(s)}>
                <span className="st-km">{km(s.km, lang)}</span>
                <span className="st-name">
                  <b>{s.brand || t.noBrand}</b>
                  <small>
                    {[
                      s.back && t.back.toLowerCase(),
                      s.offMeters < 80 ? t.atRoad : t.fromRoad(s.offMeters < 1000 ? `${num(Math.round(s.offMeters / 50) * 50, lang)} ${lang === 'uk' ? 'м' : 'm'}` : km(s.offMeters / 1000, lang)),
                      s.allDay && t.allDay,
                      s.hasFuel === null ? t.fuelUnknown : s.hasFuel ? fuelName : t.noFuel(fuelName),
                    ].filter(Boolean).join(' · ')}
                  </small>
                </span>
                {price && <span className="st-price">{num(price, lang, 2, true)}</span>}
              </button>
            </li>
          )
        })}
      </ol>
      {visible.length > FIRST && (
        <button type="button" className="btn ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? t.showLess : t.showAll(visible.length)}</button>
      )}
      <p className="hint">{t.stationsNote} {t.stationsData}, {shortDate(p.updated)}.</p>
    </section>
  )
}
