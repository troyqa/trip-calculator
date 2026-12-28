import { useRef, useState } from 'react'
import type { Dict } from '../i18n'
import { engineLabel, generationLabel, isOutdated } from '../lib/cars'
import { num, shortDate } from '../lib/format'
import type { PriceData } from '../lib/prices'
import { priceRegionOf, regionPrice } from '../lib/prices'
import { REGION_CODES, regionName } from '../lib/regions'
import { translit } from '../lib/translit'
import { FUELS, type Car, type Fuel, type Lang } from '../lib/types'
import { CarPicker } from './CarPicker'
import { Icon, NumField } from './ui'

interface Props {
  t: Dict
  lang: Lang
  car: Car
  cars: Car[]
  onCar: (patch: Partial<Car>) => void
  onSelect: (id: string) => void
  onAdd: () => void
  onDelete: () => void
  prices: PriceData | null
  pricesFailed: boolean
  /** Область, за якою зараз беруться ціни. */
  region: string | undefined
  priceRegion: string | null
  onPriceRegion: (code: string | null) => void
  manual: Partial<Record<Fuel, number>>
  onManual: (fuel: Fuel, value: number | null) => void
}

export function CarPanel(p: Props) {
  const { t, lang, car, prices } = p
  const { base } = car
  const [picking, setPicking] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => {
    setPicking(false)
    requestAnimationFrame(() => opener.current?.focus())
  }
  const selected = prices && regionPrice(prices, p.region, car.fuel)
  const ageDays = prices ? Math.floor((Date.now() - new Date(prices.date).getTime()) / 864e5) : 0
  const regionLabel = p.region && !selected?.national ? regionName(priceRegionOf(p.region) ?? '', lang) : t.average

  return (
    <section className="card" aria-labelledby="h-car">
      <div className="card-head">
        <h2 id="h-car">{t.car}</h2>
        <button type="button" className="text-btn" onClick={p.onAdd}>
          <Icon name="plus" />
          {t.addCar}
        </button>
      </div>

      {p.cars.length > 1 && (
        <div className="car-row">
          <select aria-label={t.myCar} value={car.id} onChange={(e) => p.onSelect(e.target.value)}>
            {p.cars.map((c, i) => (
              <option key={c.id} value={c.id}>{c.name || t.carNumber(i + 1)}</option>
            ))}
          </select>
          <input aria-label={t.carName} placeholder={t.carName} value={car.name} maxLength={40} onChange={(e) => p.onCar({ name: e.target.value })} />
          <button type="button" className="icon-btn" aria-label={t.deleteCar} title={t.deleteCar} onClick={p.onDelete}>
            <Icon name="trash" />
          </button>
        </div>
      )}

      {picking ? (
        <CarPicker
          key={car.id}
          t={t} lang={lang} car={car} onClose={close}
          onPick={(patch) => {
            p.onCar(patch)
            close()
          }}
        />
      ) : (base || car.passport) && car.name ? (
        <p className="car-now">
          <span>
            {p.cars.length === 1 && <strong>{lang === 'en' ? translit(car.name) : car.name}</strong>}
            {base && <span className="hint">{generationLabel(base.generation, base.from, base.to, t)}. {engineLabel(base.engine, t, lang)}</span>}
          </span>
          <button type="button" ref={opener} className="text-btn" aria-label={`${t.otherCar}: ${t.fromBase}`} onClick={() => setPicking(true)}>{p.cars.length === 1 ? t.otherCar : t.fromBase}</button>
        </p>
      ) : (
        <button type="button" ref={opener} className="btn ghost base-btn" onClick={() => setPicking(true)}>{t.fromBase}</button>
      )}

      <NumField id="consumption" big label={t.consumption} unit={t.per100} value={car.consumption} max={100} onChange={(consumption) => p.onCar({ consumption: consumption || null })} />
      {!picking && isOutdated(car) && (
        <p className="passport">
          {t.outdated}
          <button type="button" className="chip" onClick={() => setPicking(true)}>{t.updateCar}</button>
        </p>
      )}
      {!picking && base && car.consumption === base.engine[4] && (
        <p className="passport">{car.fuel === 'gas' ? t.gasNote : base.engine[6] < base.engine[4] ? t.estimate(num(base.engine[6], lang, 1)) : t.estimateUsa}</p>
      )}
      {car.consumption === null && (
        <div className="presets">
          <span>{t.typical}</span>
          {t.presets.map(([name, value]) => (
            <button type="button" key={name} className="chip" onClick={() => p.onCar({ consumption: value })}>
              {name} {num(value, lang, 1)}
            </button>
          ))}
        </div>
      )}

      <fieldset className="pylon">
        <legend>{t.fuelType}</legend>
        {FUELS.map((f) => {
          const own = p.manual[f]
          const auto = prices && regionPrice(prices, p.region, f)
          const value = own ?? auto?.price
          return (
            <label key={f} className={f === car.fuel ? 'on' : undefined}>
              <input type="radio" name="fuel" value={f} checked={f === car.fuel} onChange={() => p.onCar({ fuel: f })} />
              <span className="fuel-name">{t.fuels[f]}</span>
              <span className="fuel-price">{value ? num(value, lang, 2, true) : prices || p.pricesFailed ? t.noPrice : '…'}</span>
            </label>
          )
        })}
      </fieldset>

      <p className="source">
        {prices ? (
          <>
            {t.priceSource}, {regionLabel}:{' '}
            <a href={prices.source.url} target="_blank" rel="noreferrer">{lang === 'uk' ? prices.source.name : 'Minfin'}</a>, {shortDate(prices.date)}
          </>
        ) : (
          p.pricesFailed && t.pricesFailed
        )}
      </p>
      {ageDays > 7 && <p className="hint warn-text">{t.pricesOld(ageDays)}</p>}

      <div className="two">
        <NumField label={t.yourPriceFor(t.fuels[car.fuel])} unit="₴" value={p.manual[car.fuel] ?? null} max={1000} onChange={(v) => p.onManual(car.fuel, v || null)} />
        <div className="field">
          <label htmlFor="price-region">{t.priceArea}</label>
          <select id="price-region" value={p.priceRegion ?? ''} onChange={(e) => p.onPriceRegion(e.target.value || null)}>
            <option value="">{t.byStart}</option>
            {REGION_CODES.filter((c) => prices?.regions[c]).map((c) => (
              <option key={c} value={c}>{regionName(c, lang)}</option>
            ))}
          </select>
        </div>
      </div>
    </section>
  )
}
