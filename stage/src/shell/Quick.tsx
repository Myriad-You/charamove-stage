// Buttons that stay small until the pointer is on them, so nothing is pressed in passing: an icon at rest, its name too
// under the pointer or the keyboard's focus. A press right after the pointer came (it was on its way elsewhere) does
// nothing. Quick grows in its row, and so does Control (跳过, 暂停, 结束 over the console); under a finger Control's names stay
// and no button moves. PickMenu is the small list over a button in the console.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { tr } from '../i18n'

/** how long the pointer has to be on a button before a press counts (ms) */
const SETTLE = 220
/** how long a finger's first press on 结束 waits for the second (ms) */
const AGAIN = 3000

/** whether a press came with the pointer only just there; a finger and the keyboard always mean it */
function useSettled() {
  const came = useRef(-Infinity), passing = useRef(false)
  return {
    on: {
      onPointerEnter: (e: PointerEvent) => { came.current = e.timeStamp },
      onPointerDown: (e: PointerEvent) => { passing.current = e.pointerType === 'mouse' && e.timeStamp - came.current < SETTLE },
    },
    /** e.detail is 0 for a press by the keyboard */
    settled: (e: MouseEvent) => {
      if (e.detail !== 0 && passing.current) return false
      came.current = e.timeStamp  // the second press of a double click does not undo the first
      return true
    },
  }
}

/** a quiet button of a row: its icon, and its name while the pointer is on it */
export function Quick({ icon, label, name, className = '', title, disabled, guard, ref, onClick }: {
  icon: ReactNode; label: string; name?: string; className?: string; title?: string; disabled?: boolean; guard?: boolean; ref?: Ref<HTMLButtonElement>; onClick: () => void
}) {
  const { on, settled } = useSettled()
  return <button ref={ref} className={`quick ${className}`} aria-label={name ?? label} title={title} disabled={disabled} {...on} onClick={(e) => { if (!guard || settled(e)) onClick() }}>
    {icon}<span className="quick-name"><span>{label}</span></span></button>
}

/** one of the running session's controls. `names`: every name it can have, so under a finger it is as wide as the longest;
 *  `room`: the names of the whole bar, a line each: under the pointer it is as wide as the longest of them */
export function Control({ icon, label, name, names, room, badge, tone = '', disabled, free, onClick }: {
  icon: ReactNode; label: string; name: string; names?: string[]; room?: string; badge?: number; tone?: '' | 'end' | 'go'; disabled?: boolean
  /** nothing is lost by a press in passing (对话记录) */
  free?: boolean; onClick: () => void
}) {
  const { on, settled } = useSettled(), finger = useRef(false), [again, setAgain] = useState(false)
  useEffect(() => { if (!again) return; const timer = setTimeout(() => setAgain(false), AGAIN); return () => clearTimeout(timer) }, [again])
  const press = (e: MouseEvent) => {
    if (!free && !settled(e)) return
    // a finger can't rest on a button to see its name: 结束 asks for a second press (so does a pen)
    if (tone === 'end' && finger.current && !again) { setAgain(true); return }
    setAgain(false); onClick()
  }
  const once = tr('再点一次')
  return <button className={`control ${tone}${again ? ' again' : ''}`} aria-label={again ? `${name}：${once}` : name} disabled={disabled}
    onPointerEnter={on.onPointerEnter} onPointerDown={(e) => { on.onPointerDown(e); finger.current = e.pointerType !== 'mouse' }} onKeyDown={() => { finger.current = false }} onClick={press}>
    {[...new Set([label, ...(names ?? []), ...(tone === 'end' ? [once] : [])])].map((n) => <span className="control-room" aria-hidden="true" key={n}>{n}</span>)}
    <span className="control-face">{icon}<span className="quick-name"><span data-room={room}>{again ? once : label}</span></span>{!!badge && <em>{badge > 99 ? '99+' : badge}</em>}</span>
  </button>
}

export type PickItem = { icon: ReactNode; label: string; value?: string; ok?: boolean; hint?: string; on?: boolean; disabled?: boolean; onPick?: () => void }

/** a small list over its button; a press elsewhere, Esc and a choice close it. `choice`: one of the items is the one in use */
export function PickMenu({ name, items, className = '', children, choice, side = 'right' }: { name: string; items: PickItem[]; className?: string; children?: ReactNode; choice?: boolean; side?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: globalThis.PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    // this list first: the card, the selection and hands-free that Esc would close stay
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); button.current?.focus(); return }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      const all = [...box.current!.querySelectorAll<HTMLButtonElement>('.pick-list button:not(:disabled)')]
      if (!all.length) return
      e.preventDefault(); e.stopPropagation()
      const at = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + all.length) % all.length].focus()
    }
    const left = (e: FocusEvent) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false) }
    const el = box.current!
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true); el.addEventListener('focusout', left)
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); el.removeEventListener('focusout', left) }
  }, [open])
  return <span className={`pick-anchor ${className}`} ref={box}>
    <button className="pick-button" ref={button} aria-label={name} title={children ? undefined : name} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{children ?? <ChevronDown size={13} />}</button>
    {open && <div className={`card pick-list ${side}`} role="menu" aria-label={name} data-owns-escape>{items.map((item) => {
      const inside = <>{item.icon}<span>{item.label}</span><span className={`v${item.ok ? ' ok' : ''}`}>{item.on ? <Check size={14} /> : item.value}</span>{item.hint && <small>{item.hint}</small>}</>
      return item.onPick ? <button key={item.label} className="pick-item" role={choice ? 'menuitemradio' : 'menuitem'} aria-checked={choice ? !!item.on : undefined} disabled={item.disabled} onClick={() => { setOpen(false); button.current?.focus(); item.onPick!() }}>{inside}</button>
        : <div key={item.label} className="pick-item" role="presentation">{inside}</div>
    })}</div>}
  </span>
}
