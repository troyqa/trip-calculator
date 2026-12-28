import type { Dict } from '../i18n'
import { money, num } from '../lib/format'
import type { Car, Lang, Settings } from '../lib/types'
import { Fold, NumField, Switch } from './ui'

interface Props {
  t: Dict
  lang: Lang
  car: Car
  onCar: (patch: Partial<Car>) => void
  settings: Settings
  onSettings: (patch: Partial<Settings>) => void
  open: Record<string, boolean>
  onOpen: (key: string, open: boolean) => void
}

export function ExtrasPanel({ t, lang, car, onCar, settings: s, onSettings, open, onOpen }: Props) {
  const extras = (s.parking ?? 0) + (s.tolls ?? 0) + (s.food ?? 0)
  const curfewOn = s.curfewFrom !== s.curfewTo && s.curfewFrom && s.curfewTo
  const fold = (key: string) => ({ open: !!open[key], onToggle: (v: boolean) => onOpen(key, v) })
  return (
    <section className="card folds">
      <Fold {...fold('people')} title={t.peopleTitle} summary={String(s.people) + (s.driverPays || s.people === 1 ? '' : ' − 1')}>
        <div className="stepper">
          <span id="people-l">{t.people}</span>
          <div role="group" aria-labelledby="people-l">
            <button type="button" aria-label="−1" disabled={s.people <= 1} onClick={() => onSettings({ people: s.people - 1 })}>−</button>
            <output aria-live="polite">{s.people}</output>
            <button type="button" aria-label="+1" disabled={s.people >= 20} onClick={() => onSettings({ people: s.people + 1 })}>+</button>
          </div>
        </div>
        {s.people > 1 && <Switch label={t.driverPays} checked={s.driverPays} onChange={(driverPays) => onSettings({ driverPays })} />}
      </Fold>

      <Fold {...fold('tank')} id="tank" title={t.tankTitle} summary={car.tank === null ? '—' : `${car.level === null ? '' : `${num(car.level, lang, 1)} / `}${num(car.tank, lang, 1)} ${t.l}`}>
        <div className="two">
          <NumField id="tank-size" label={t.tank} unit={t.l} value={car.tank} max={1000} onChange={(tank) => onCar({ tank: tank || null })} />
          <NumField label={t.level} unit={t.l} value={car.level} max={1000} error={car.tank !== null && car.level !== null && car.level > car.tank ? t.levelTooBig : undefined} onChange={(level) => onCar({ level })} />
        </div>
        {car.tank !== null && (
          <input type="range" aria-label={t.level} min={0} max={car.tank} step={car.tank / 20} value={Math.min(car.level ?? 0, car.tank)} onChange={(e) => onCar({ level: Math.round(Number(e.target.value) * 10) / 10 })} />
        )}
        <p className="hint">{t.refuelReserve}</p>
      </Fold>

      <Fold {...fold('wear')} title={t.wearTitle} summary={s.wearOn && s.wearRate ? `${num(s.wearRate, lang, 2)} ${t.uahKm}` : '—'}>
        <Switch label={t.wearOn} checked={s.wearOn} onChange={(wearOn) => onSettings({ wearOn })} />
        {s.wearOn && <NumField label={t.wearRate} unit={t.uahKm} value={s.wearRate} max={1000} onChange={(wearRate) => onSettings({ wearRate })} />}
        <p className="hint">{t.wearHint}</p>
      </Fold>

      <Fold {...fold('extras')} title={t.extrasTitle} summary={extras ? money(extras, lang) : '—'}>
        <div className="three">
          <NumField label={t.parking} unit="₴" value={s.parking} onChange={(parking) => onSettings({ parking })} />
          <NumField label={t.tolls} unit="₴" value={s.tolls} onChange={(tolls) => onSettings({ tolls })} />
          <NumField label={t.food} unit="₴" value={s.food} onChange={(food) => onSettings({ food })} />
        </div>
      </Fold>

      <Fold {...fold('time')} title={t.timeTitle} summary={curfewOn ? `${s.curfewFrom}–${s.curfewTo}` : t.off}>
        <div className="field">
          <label htmlFor="departure">{t.departure}</label>
          <input id="departure" type="datetime-local" value={s.departure} onChange={(e) => onSettings({ departure: e.target.value })} />
          {!s.departure && <p className="hint">{t.departureNow}</p>}
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="cf">{t.curfew}: {t.curfewFrom.toLowerCase()}</label>
            <input id="cf" type="time" value={s.curfewFrom} onChange={(e) => onSettings({ curfewFrom: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="ct">{t.curfew}: {t.curfewTo.toLowerCase()}</label>
            <input id="ct" type="time" value={s.curfewTo} onChange={(e) => onSettings({ curfewTo: e.target.value })} />
          </div>
        </div>
        <p className="hint">{t.curfewHint}</p>
      </Fold>
    </section>
  )
}
