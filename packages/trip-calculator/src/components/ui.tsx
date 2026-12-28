import { useEffect, useId, useState, type ReactNode } from 'react'
import { parseNum } from '../lib/format'

interface NumFieldProps {
  label: string
  unit?: string
  value: number | null
  onChange: (value: number | null) => void
  max?: number
  error?: string
  big?: boolean
  id?: string
}

/** Поле для числа: приймає кому, не заважає друкувати, порожнє означає null. */
export function NumField({ label, unit, value, onChange, max = 1e6, error, big, id }: NumFieldProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','))
  useEffect(() => {
    // Значення змінилося ззовні (інше авто, приклад): показати його.
    setText((t) => (parseNum(t) === value ? t : value === null ? '' : String(value).replace('.', ',')))
  }, [value])
  const bad = text.trim() !== '' && (parseNum(text) === null || (parseNum(text) ?? 0) > max)
  return (
    <div className={`field${big ? ' field-big' : ''}`}>
      <label htmlFor={fieldId}>{label}</label>
      <div className="field-box" data-bad={bad || !!error || undefined}>
        <input
          id={fieldId}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={bad || !!error}
          aria-describedby={error ? `${fieldId}-e` : undefined}
          onChange={(e) => {
            setText(e.target.value)
            const n = parseNum(e.target.value)
            onChange(n !== null && n <= max ? n : null)
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {error && <p className="field-error" id={`${fieldId}-e`}>{error}</p>}
    </div>
  )
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden="true" />
      <span>{label}</span>
    </label>
  )
}

export function Fold({ title, summary, open, onToggle, children, id }: { title: string; summary: string; open: boolean; onToggle: (open: boolean) => void; children: ReactNode; id?: string }) {
  return (
    <details className="fold" id={id} open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <span className="fold-title">{title}</span>
        <span className="fold-sum">{summary}</span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

const PATHS: Record<string, string> = {
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  swap: 'M8 4v15M4 15l4 4 4-4M16 20V5M12 9l4-4 4 4',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  locate: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  share: 'M12 15V4M8 7l4-4 4 4M5 12v7h14v-7',
  out: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  fuel: 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h11M7.5 7.5h4v3h-4zM14 11h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V9l-3-3',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
}

export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth={name === 'grip' ? 2.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
