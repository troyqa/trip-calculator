import { useEffect, useId, useRef, useState } from 'react'
import type { Dict } from '../i18n'
import { distanceKm } from '../lib/geo'
import { findUrl } from '../lib/gmaps'
import { normalize, searchLocal, searchOnline, type Suggestion } from '../lib/places'
import { translit } from '../lib/translit'
import type { Lang, Place } from '../lib/types'
import { Icon } from './ui'

interface Props {
  t: Dict
  lang: Lang
  label: string
  place: Place | null
  recent: Place[]
  onChange: (place: Place | null) => void
  onLocate: () => void
  onPickOnMap: () => void
  onPasteLink: (text: string) => void
}

type Option = { kind: 'place'; place: Suggestion } | { kind: 'locate' } | { kind: 'map' }

export const shown = (name: string, lang: Lang) => (lang === 'en' ? translit(name) : name)

export function PlaceInput({ t, lang, label, place, recent, onChange, onLocate, onPickOnMap, onPasteLink }: Props) {
  const id = useId()
  const [text, setText] = useState(place ? shown(place.name, lang) : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [local, setLocal] = useState<Suggestion[]>([])
  const [online, setOnline] = useState<Suggestion[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const typed = useRef(false)

  useEffect(() => {
    typed.current = false
    setText(place ? shown(place.name, lang) : '')
  }, [place, lang])

  const query = typed.current ? text.trim() : ''
  useEffect(() => {
    if (query.length < 2) {
      setLocal([])
      setOnline([])
      setStatus('idle')
      return
    }
    const abort = new AbortController()
    searchLocal(query, lang)
      .then((r) => !abort.signal.aborted && setLocal(r))
      .catch(() => !abort.signal.aborted && setLocal([]))
    setOnline([])
    if (query.length < 3) return () => abort.abort()
    setStatus('loading')
    const timer = setTimeout(() => {
      searchOnline(query, abort.signal)
        .then((r) => {
          setOnline(r)
          setStatus('done')
        })
        .catch(() => !abort.signal.aborted && setStatus('error'))
    }, 450)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [query, lang])

  const places: Suggestion[] = query
    ? [...local, ...online.filter((o) => !local.some((l) => normalize(l.name) === normalize(o.name) && distanceKm(l, o) < 6))].slice(0, 9)
    : recent.map((p) => ({ ...p, detail: t.recent }))
  const options: Option[] = [
    ...(query ? [] : [{ kind: 'locate' } as const, { kind: 'map' } as const]),
    ...places.map((p) => ({ kind: 'place', place: p }) as const),
    ...(query && status !== 'loading' && !places.length ? [{ kind: 'map' } as const] : []),
  ]

  const choose = (o: Option) => {
    setOpen(false)
    setActive(-1)
    if (o.kind === 'locate') onLocate()
    else if (o.kind === 'map') onPickOnMap()
    else {
      const { detail: _, ...rest } = o.place
      onChange(rest)
      typed.current = false
      setText(shown(rest.name, lang))
    }
  }

  const unfinished = typed.current && !!text.trim() && !place && !open
  return (
    <div className="place">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-invalid={unfinished || undefined}
        placeholder={label}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        value={text}
        onFocus={(e) => {
          e.currentTarget.select()
          setOpen(true)
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false)
          if (!typed.current) return
          const exact = local.find((l) => [normalize(l.name), translit(l.name).toLowerCase()].includes(normalize(text)))
          if (exact) choose({ kind: 'place', place: exact })
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text')
          if (findUrl(pasted)) {
            e.preventDefault()
            onPasteLink(pasted)
          }
        }}
        onChange={(e) => {
          typed.current = true
          setText(e.target.value)
          setOpen(true)
          setActive(-1)
          if (place) {
            // Точка вже не відповідає тексту, тож маршрут її не враховує, доки не вибрано нову.
            const value = e.target.value
            onChange(null)
            queueMicrotask(() => {
              typed.current = true
              setText(value)
            })
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            const n = options.length
            if (n) setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % n : (a <= 0 ? n : a) - 1))
          } else if (e.key === 'Enter' && open) {
            const first = options.find((o) => o.kind === 'place')
            const o = active >= 0 ? options[active] : query ? first : undefined
            if (o) {
              e.preventDefault()
              choose(o)
            }
          } else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {unfinished && <p className="field-error">{t.chooseFromList}</p>}
      {open && (
        <div className="menu">
          <ul role="listbox" id={`${id}-list`} aria-label={label}>
            {options.map((o, i) => (
              <li
                key={o.kind === 'place' ? `${o.place.lat},${o.place.lng},${i}` : o.kind}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : undefined}
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  choose(o)
                  ;(e.currentTarget.closest('.place')?.querySelector('input') as HTMLElement | null)?.blur()
                }}
              >
                <Icon name={o.kind === 'locate' ? 'locate' : o.kind === 'map' ? 'pin' : query ? 'pin' : 'clock'} />
                {o.kind === 'place' ? (
                  <span>
                    <b>{shown(o.place.name, lang)}</b>
                    <small>{shown(o.place.detail, lang)}</small>
                  </span>
                ) : (
                  <span>{o.kind === 'locate' ? t.myLocation : t.pickOnMap}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="menu-note" role="status">
            {query && status === 'loading' && t.searching}
            {query && status === 'done' && !places.length && t.nothingFound}
            {query && status === 'error' && t.searchOffline}
          </p>
        </div>
      )}
    </div>
  )
}
