// The settings' own small parts, shared by the right panel's cards (Inspector.tsx, WidgetSettings.tsx).
import { useEffect, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { tr } from './i18n'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="section"><h3>{tr(title)}</h3>{children}</section>
}

export function Seg<T extends string | number>({ value, options, set }: { value: T; options: readonly { id: T; label: string; title?: string; hint?: string; disabled?: boolean }[]; set: (v: T) => void }) {
  return <div className="seg">{options.map((o) => <button key={String(o.id)} className={o.id === value ? 'on' : ''} title={tr(o.title ?? o.hint ?? '')} disabled={o.disabled} onClick={() => set(o.id)}>{tr(o.label ?? '')}</button>)}</div>
}

export function Switch({ label, on, set, hint }: { label: string; on: boolean; set: (on: boolean) => void; hint?: string }) {
  return (
    <label className="switch" title={hint ? tr(hint) : undefined}>
      <span>{tr(label)}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><i />
    </label>
  )
}

/** a search over a list: its name for a screen reader, and what may be typed */
export function SearchBox({ label, hint, value, set, className = '', autoFocus }: { label: string; hint?: string; value: string; set: (value: string) => void; className?: string; autoFocus?: boolean }) {
  return <label className={`search ${className}`}><Search /><input type="search" autoFocus={autoFocus} value={value} aria-label={tr(label)} placeholder={tr(hint ?? label)} onChange={(e) => set(e.target.value)} /></label>
}

export function Slider({ label, value, min, max, step, show, set, commit = false }: { label: string; value: number; min: number; max: number; step?: number; show: string | ((value: number) => string); set: (v: number) => void; commit?: boolean }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const release = () => { if (commit && draft !== value) set(draft) }
  const current = commit ? draft : value
  return (
    <label className="field"><span>{tr(label)} <b>{typeof show === 'function' ? show(current) : show}</b></span>
      <input type="range" min={min} max={max} step={step ?? 1} value={current} onChange={(e) => { const next = +e.target.value; setDraft(next); if (!commit) set(next) }} onPointerUp={release} onKeyUp={release} onBlur={release}
        style={{ ['--p' as string]: `${((current - min) / (max - min)) * 100}%` }} />
    </label>
  )
}
