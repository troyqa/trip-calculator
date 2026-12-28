import type { Dict } from '../i18n'
import type { CostResult, RefuelResult } from '../lib/calc'
import { duration, km, litres, money, num } from '../lib/format'
import type { Station } from '../lib/stations'
import type { Car, Lang, Leg, Settings } from '../lib/types'
import { shown } from './PlaceInput'
import { Icon } from './ui'

export function Board({ t, lang, cost, people }: { t: Dict; lang: Lang; cost: CostResult; people: number }) {
  return (
    <div className="board">
      <div className="board-main">
        <span>{t.total}</span>
        <strong data-testid="total">{money(cost.total, lang)}</strong>
      </div>
      <div className="board-side">
        <div>
          <span>{t.perPerson}</span>
          <strong data-testid="per-person">{money(cost.perPerson, lang)}</strong>
          {people > 1 && <small>{t.payers(cost.payers)}</small>}
        </div>
        <div>
          <span>{t.perKm}</span>
          <strong>{num(cost.perKm, lang, 2)}{'\u00a0'}₴</strong>
        </div>
      </div>
    </div>
  )
}

/** Дорожній вказівник: куди й скільки кілометрів. */
export function RoadSign({ t, lang, title, names, legs, testId }: { t: Dict; lang: Lang; title?: string; names: string[]; legs: Leg[]; testId?: string }) {
  const total = legs.reduce((a, l) => ({ distanceKm: a.distanceKm + l.distanceKm, durationMin: a.durationMin + l.durationMin }), { distanceKm: 0, durationMin: 0 })
  return (
    <div className="sign" data-testid={testId}>
      <p className="sign-from">
        {title ? `${title}: ` : ''}
        {shown(names[0], lang)}
      </p>
      <ol>
        {legs.map((l, i) => (
          <li key={i}>
            <span className="sign-name">{shown(names[i + 1], lang)}</span>
            <span className="sign-time">{duration(l.durationMin, lang)}</span>
            <span className="sign-km">{km(l.distanceKm, lang)}</span>
          </li>
        ))}
      </ol>
      {legs.length > 1 && (
        <p className="sign-total">
          <span className="sign-name">{t.wholeTrip}</span>
          <span className="sign-time">{duration(total.durationMin, lang)}</span>
          <span className="sign-km">{km(total.distanceKm, lang)}</span>
        </p>
      )}
    </div>
  )
}

export function Breakdown({ t, lang, cost, price, distanceKm, settings: s }: { t: Dict; lang: Lang; cost: CostResult; price: number; distanceKm: number; settings: Settings }) {
  const rows: [string, string, number][] = [[t.fuelRow, `${litres(cost.litres, lang)} × ${num(price, lang, 2, true)} ₴`, cost.fuel]]
  if (cost.wear) rows.push([t.wearRow, `${km(distanceKm, lang)} × ${num(s.wearRate ?? 0, lang, 2)} ₴`, cost.wear])
  if (s.parking) rows.push([t.parking, '', s.parking])
  if (s.tolls) rows.push([t.tolls, '', s.tolls])
  if (s.food) rows.push([t.food, '', s.food])
  return (
    <section aria-labelledby="h-break">
      <h3 id="h-break">{t.breakdown}</h3>
      <dl className="breakdown" data-testid="breakdown">
        {rows.map(([name, how, value]) => (
          <div key={name}>
            <dt>{name}{how && <small>{how}</small>}</dt>
            <dd>{money(value, lang)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

interface RefuelProps {
  t: Dict
  lang: Lang
  car: Car
  price: number | null
  refuel: RefuelResult | null
  advice: Station[]
  onFill: () => void
  onStation: (s: Station) => void
}

export function Refuel({ t, lang, car, price, refuel, advice, onFill, onStation }: RefuelProps) {
  if (!refuel || car.tank === null)
    return (
      <section aria-labelledby="h-refuel" className="refuel">
        <h3 id="h-refuel">{t.refuelTitle}</h3>
        <p>{car.tank ? t.refuelAskLevel : t.refuelAsk} <button type="button" className="link" onClick={onFill}>{t.refuelFill}</button></p>
      </section>
    )
  const [first, ...rest] = refuel.stopsKm
  return (
    <section aria-labelledby="h-refuel" className={`refuel ${refuel.enough ? 'ok' : 'need'}`} data-testid="refuel">
      <h3 id="h-refuel"><Icon name="fuel" />{t.refuelTitle}</h3>
      {refuel.enough ? (
        <p>{t.enough(litres(refuel.leftLitres, lang))}</p>
      ) : (
        <>
          <p><b>{t.refuelNeed(litres(refuel.buyLitres, lang), money(refuel.buyLitres * (price ?? 0), lang))}</b></p>
          <p>
            {first < 1 ? t.refuelNow : t.refuelBefore(km(Math.floor(first), lang))}
            {rest.length > 0 && ` ${t.refuelNext(rest.map((k) => km(Math.floor(k), lang)).join(', '))}`}
          </p>
          {first >= 1 && advice.length > 0 && (
            <>
              <p>{t.refuelAdvice}</p>
              <ul className="advice">
                {advice.map((s) => (
                  <li key={`${s.lat}${s.lng}${s.km}`}>
                    <button type="button" className="chip" onClick={() => onStation(s)}>{s.brand || t.noBrand}, {km(Math.floor(s.km), lang)}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <p className="hint">{t.refuelReserve}</p>
    </section>
  )
}
