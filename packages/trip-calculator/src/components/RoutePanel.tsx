import { useRef, useState } from 'react'
import type { Dict } from '../i18n'
import { newId, type Lang, type Place, type Stop } from '../lib/types'
import { PlaceInput } from './PlaceInput'
import { Icon, Switch } from './ui'

interface Props {
  t: Dict
  lang: Lang
  stops: Stop[]
  setStops: (update: (stops: Stop[]) => Stop[]) => void
  recent: Place[]
  roundTrip: boolean
  directReturn: boolean
  onRoundTrip: (v: boolean) => void
  onDirectReturn: (v: boolean) => void
  onLocate: (id: string) => void
  onPickOnMap: (id: string) => void
  onImport: (text: string) => void
  message: { text: string; bad?: boolean } | null
}

export const stopLabel = (i: number, n: number) => (i === 0 ? 'A' : i === n - 1 ? 'B' : String(i))

export function RoutePanel(p: Props) {
  const { t, lang, stops, setStops } = p
  const list = useRef<HTMLOListElement>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [link, setLink] = useState('')

  const move = (id: string, to: number) =>
    setStops((s) => {
      const from = s.findIndex((x) => x.id === id)
      if (from < 0 || to < 0 || to >= s.length || from === to) return s
      const next = [...s]
      next.splice(to, 0, ...next.splice(from, 1))
      return next
    })

  const roleName = (i: number) => (i === 0 ? t.from : i === stops.length - 1 ? t.to : t.via)

  return (
    <section className="card route" aria-labelledby="h-route">
      <div className="card-head">
        <h2 id="h-route">{t.route}</h2>
        <button type="button" className="text-btn" aria-expanded={importing} onClick={() => setImporting(!importing)}>
          <Icon name="link" />
          {t.importTitle}
        </button>
      </div>

      {importing && (
        <form
          className="import"
          onSubmit={(e) => {
            e.preventDefault()
            p.onImport(link)
            setLink('')
          }}
        >
          <label htmlFor="gm-link">{t.importLabel}</label>
          <div className="import-row">
            <input id="gm-link" autoComplete="off" placeholder="https://www.google.com/maps/dir/…" value={link} onChange={(e) => setLink(e.target.value)} />
            <button className="btn" disabled={!link.trim()}>{t.importGo}</button>
          </div>
          <p className="hint">{t.importHint}</p>
        </form>
      )}

      <ol className="stops" ref={list}>
        {stops.map((s, i) => (
          <li key={s.id} className={dragging === s.id ? 'dragging' : undefined}>
            <button
              type="button"
              className="grip"
              aria-label={`${roleName(i)}. ${t.reorder}`}
              title={t.reorder}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                move(s.id, i + (e.key === 'ArrowUp' ? -1 : 1))
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                setDragging(s.id)
              }}
              onPointerMove={(e) => {
                if (dragging !== s.id || !list.current) return
                const rows = [...list.current.children].map((r) => r.getBoundingClientRect())
                const at = rows.findIndex((r) => e.clientY < r.bottom)
                move(s.id, at === -1 ? rows.length - 1 : at)
              }}
              onPointerUp={() => setDragging(null)}
              onPointerCancel={() => setDragging(null)}
            >
              <span className={`badge ${i === 0 ? 'a' : i === stops.length - 1 ? 'b' : ''}`}>{stopLabel(i, stops.length)}</span>
              <Icon name="grip" />
            </button>
            <PlaceInput
              t={t}
              lang={lang}
              label={roleName(i)}
              place={s.place}
              recent={p.recent}
              onChange={(place) => setStops((all) => all.map((x) => (x.id === s.id ? { ...x, place } : x)))}
              onLocate={() => p.onLocate(s.id)}
              onPickOnMap={() => p.onPickOnMap(s.id)}
              onPasteLink={p.onImport}
            />
            {stops.length > 2 && (
              <button type="button" className="icon-btn" aria-label={`${t.removeStop}: ${stopLabel(i, stops.length)}`} title={t.removeStop} onClick={() => setStops((all) => all.filter((x) => x.id !== s.id))}>
                <Icon name="x" />
              </button>
            )}
            {stops.length === 2 && i === 0 && (
              <button type="button" className="icon-btn swap" aria-label={t.swap} title={t.swap} onClick={() => setStops((all) => [...all].reverse())}>
                <Icon name="swap" />
              </button>
            )}
          </li>
        ))}
      </ol>

      <div className="route-foot">
        <button
          type="button"
          className="text-btn"
          disabled={stops.length >= 12}
          onClick={() => setStops((all) => [...all.slice(0, -1), { id: newId(), place: null }, all[all.length - 1]])}
        >
          <Icon name="plus" />
          {t.addStop}
        </button>
        {stops.length > 2 && (
          <button type="button" className="text-btn" onClick={() => setStops((all) => [...all].reverse())}>
            <Icon name="swap" />
            {t.swap}
          </button>
        )}
      </div>
      <div className="switches">
        <Switch label={t.roundTrip} checked={p.roundTrip} onChange={p.onRoundTrip} />
        {p.roundTrip && stops.length > 2 && <Switch label={t.directReturn} checked={p.directReturn} onChange={p.onDirectReturn} />}
      </div>
      <p className={`message${p.message?.bad ? ' bad' : ''}`} role="status">{p.message?.text}</p>
    </section>
  )
}
