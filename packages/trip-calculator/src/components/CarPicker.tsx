import { useEffect, useRef, useState } from 'react'
import type { Dict } from '../i18n'
import { applyEngine, carTitle, engineLabel, generationLabel, loadCars, modelLabel, type Generation } from '../lib/cars'
import { num } from '../lib/format'
import type { Car, Lang } from '../lib/types'

interface Props {
  t: Dict
  lang: Lang
  car: Car
  onPick: (patch: Partial<Car>) => void
  onClose: () => void
}

const unique = (list: string[]) => [...new Set(list)]

/** Марка, модель, роки, двигун. Якщо вибір один, він робиться сам. */
export function CarPicker({ t, lang, car, onPick, onClose }: Props) {
  const [all, setAll] = useState<Generation[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [gen, setGen] = useState('')
  const [engine, setEngine] = useState('')
  const init = useRef(car)
  const first = useRef<HTMLSelectElement>(null)

  useEffect(() => {
    let live = true
    setFailed(false)
    loadCars().then(
      (c) => {
        if (!live) return
        setAll(c)
        // Уже вибране авто відкривається зі своєю маркою й моделлю.
        const { name, base } = init.current
        const same = c.filter((g) => name && (carTitle(g, 'uk') === name || carTitle(g, 'en') === name))
        if (!same.length) return
        setBrand(same[0][0])
        setModel(same[0][1])
        const at = base ? same.findIndex((g) => g[2] === base.generation && g[3] === base.from) : -1
        if (at >= 0) setGen(String(at))
      },
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [attempt])
  useEffect(() => first.current?.focus(), [all])

  const models = all ? unique(all.filter((g) => g[0] === brand).map((g) => g[1])) : []
  const gens = all ? all.filter((g) => g[0] === brand && g[1] === model) : []
  const chosen = gens.length === 1 ? gens[0] : gens[Number(gen || -1)]
  const engines = chosen?.[5] ?? []
  const picked = engines.length === 1 ? engines[0] : engines[Number(engine || -1)]

  if (failed)
    return (
      <div className="picker">
        <p>{t.baseFailed} <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></p>
      </div>
    )

  return (
    <form
      className="picker"
      aria-label={t.fromBase}
      aria-busy={!all}
      onSubmit={(e) => {
        e.preventDefault()
        if (chosen && picked) onPick(applyEngine(car, carTitle(chosen, lang), chosen, picked))
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="picker-grid">
        <div className="field">
          <label htmlFor="base-brand">{t.brand}</label>
          <select id="base-brand" ref={first} disabled={!all} value={brand} onChange={(e) => { setBrand(e.target.value); setModel(''); setGen(''); setEngine('') }}>
            <option value="">{all ? t.choose : t.loading}</option>
            {all && unique(all.map((g) => g[0])).map((b) => <option key={b} value={b}>{modelLabel(b, lang)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="base-model">{t.model}</label>
          <select id="base-model" disabled={!brand} value={model} onChange={(e) => { setModel(e.target.value); setGen(''); setEngine('') }}>
            <option value="">{t.choose}</option>
            {models.map((m) => <option key={m} value={m}>{modelLabel(m, lang)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="base-gen">{t.years}</label>
          <select id="base-gen" disabled={!model} value={gens.length === 1 ? '0' : gen} onChange={(e) => { setGen(e.target.value); setEngine('') }}>
            <option value="">{t.choose}</option>
            {gens.map((g, i) => <option key={i} value={i}>{generationLabel(g[2], g[3], g[4], t)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="base-engine">{t.engine}</label>
          <select id="base-engine" disabled={!chosen} value={engines.length === 1 ? '0' : engine} onChange={(e) => setEngine(e.target.value)}>
            <option value="">{t.choose}</option>
            {(['p', 'h', 'd'] as const).filter((k) => engines.some((x) => x[1] === k)).map((k) => (
              <optgroup key={k} label={t.engineGroups[k]}>
                {engines.map((x, i) => x[1] === k && <option key={i} value={i}>{engineLabel(x, t, lang)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
      <p className="picker-sum" aria-live="polite">
        {picked ? t.baseSummary(num(picked[4], lang, 1), String(picked[5])) : <span className="hint">{t.baseMissing}</span>}
      </p>
      <div className="picker-row">
        <button type="submit" className="btn" disabled={!picked}>{t.apply}</button>
        <button type="button" className="btn ghost" onClick={onClose}>{t.cancel}</button>
      </div>
    </form>
  )
}
