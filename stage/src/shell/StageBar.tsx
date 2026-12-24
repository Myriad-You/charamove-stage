// The bar over the stage (a wide window): who is on the stage and what each is doing, 请朋友上台, and the tools that add
// things. At rest it is faces and icons alone, so the stage keeps the room; under the pointer it spreads out with the
// names. It spreads around the cell the pointer is on, which stays where it is, and the stage never changes size.
// A narrow window has the cast as a sheet instead (Cast.tsx).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Eye, EyeOff, StepForward, Users, Volume2, VolumeX } from 'lucide-react'
import { talk, useConversation } from '../conversation'
import { store, useScene, type CharacterItem } from '../scene'
import { ActorRow, doing, FriendState } from './Cast'
import { Rail } from './Rail'
import { useFace } from './faces'
import { ui, useUi } from './ui'
import { getLocale, tr } from '../i18n'
import './stage-bar.css'

/** how long the pointer rests on the bar before it spreads, and stays off it before it closes */
const OPEN_AFTER = 90, CLOSE_AFTER = 320
/** what spreading adds to a named cell besides the name: the gap before it and the wider padding (stage-bar.css) */
const NAMED = 13
/** the most characters that stand in the bar; with more, one place is 更多's, where the others are */
const MOST = 4
/** what stands in it takes this much, and more where it is tight: the tools with their names (the longest language's),
 *  a face's cell with the gap after it, and the 开播 steps' button */
const WIDE = { tools: 356, cell: 48, guide: 124 }, TIGHT = { tools: 276, cell: 44, guide: 62 }

type Popup = { of: 'character'; id: string } | { of: 'more' } | null
const middle = (e: Element) => { const box = e.getBoundingClientRect(); return box.x + box.width / 2 }

/** `top`: where it stands (App.tsx). `guide`: the 开播 steps, told where to say how many are done.
 *  `onCard`: the middle of the button a card opened from, for the card to stand under */
export function StageBar({ top, onFriend, friendOn, guide, onCard }: {
  top: number; onFriend?: () => void; friendOn?: boolean; guide: ((count: (done: number) => void) => ReactNode) | null; onCard: (x: number) => void
}) {
  const { scene, selected } = useScene(), conv = useConversation(), { pop } = useUi()
  const root = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false), [shift, setShift] = useState(0), [asked, setPopup] = useState<Popup>(null)
  const [guideOpen, setGuideOpen] = useState(true), [steps, setSteps] = useState(0)
  const [aside, setAside] = useState(false)
  const timer = useRef(0), over = useRef(false), touch = useRef(false)
  // a narrower bar: fewer faces, and no names where they don't fit (a face says its own when the pointer rests on it)
  const [area, setArea] = useState(1000), tight = area < 660, locale = getLocale()
  const cast = scene.items.filter((i): i is CharacterItem => i.kind === 'character')
  const size = tight ? TIGHT : WIDE, places = Math.min(MOST, Math.floor((area - size.tools - (onFriend ? size.cell : 0) - (guide ? size.guide : 0)) / size.cell))
  const shown = cast.length > places ? cast.slice(0, Math.max(0, places - 1)) : cast, rest = cast.slice(shown.length)
  // a character gone from the bar takes its menu along
  const popup = asked && (asked.of === 'more' ? rest.length > 0 : shown.some((c) => c.id === asked.id)) ? asked : null
  const [names, setNames] = useState<'all' | 'cast' | 'none'>('all')
  const opened = pop === 'add' || pop === 'widgets' || pop === 'collab' ? pop : null
  const open = near || !!popup || !!opened

  /** the bar as it stands closed or spread, with nothing moving, while `read` measures it */
  const settled = <T,>(spread: boolean, read: (bar: HTMLElement) => T): T => {
    const el = root.current!, was = el.classList.contains('open')
    el.classList.add('still'); el.classList.toggle('open', spread)
    const found = read(card.current!)
    el.classList.toggle('open', was); void card.current!.offsetWidth; el.classList.remove('still')
    return found
  }
  /** spreads it so that the cell `at` is in stays under the pointer (as far as the bar's own room goes) */
  const spread = (at: Element | null) => {
    if (!root.current || !card.current || root.current.classList.contains('open')) return setNear(true)
    const cell = at?.closest('button')?.querySelector('.face, svg'), was = cell ? middle(cell) : 0
    setShift(settled(true, (bar) => {
      bar.style.left = '0px'
      const box = bar.getBoundingClientRect(), side = root.current!.getBoundingClientRect(), want = cell ? was - middle(cell) : 0
      bar.style.left = ''
      return Math.round(Math.max(side.left - box.left, Math.min(side.right - box.right, want)))
    }))
    setNear(true)
  }

  useLayoutEffect(() => {
    const el = root.current!, measure = () => setArea(el.clientWidth)
    measure()
    const seen = new ResizeObserver(measure); seen.observe(el)
    return () => seen.disconnect()
  }, [])
  // how wide it is at rest: measured only when what stands in it changes, as measuring ends a move that is going on
  const rest0 = useRef(0), words = cast.map((c) => c.name + doing(c, conv)).join()
  useLayoutEffect(() => { rest0.current = settled(false, (bar) => bar.offsetWidth) }, [tight, !!guide, !!onFriend, shown.length, rest.length, locale])
  // each name's width, for the transition; and how many of them there is room for, keeping every cell in its place
  useLayoutEffect(() => {
    const widths = [...root.current!.querySelectorAll<HTMLElement>('.sb-name')].map((name) => {
      const w = Math.ceil((name.firstElementChild as HTMLElement).offsetWidth); name.style.setProperty('--w', w + 'px')
      return { w: w + NAMED, friend: !!name.closest('.cast-friend') }
    })
    // it may have to spread to one side alone, so half of the room beside it at rest is what there is
    const closed = rest0.current, fits = (list: { w: number }[]) => closed + list.reduce((sum, one) => sum + one.w, 0) <= (area + closed) / 2
    setNames(fits(widths) ? 'all' : fits(widths.filter((one) => !one.friend)) ? 'cast' : 'none')
  }, [area, tight, !!guide, !!onFriend, shown.length, rest.length, locale, words])
  useEffect(() => setShift(0), [area])
  // a card opened from the bar, or from anywhere else, stands under its button
  useLayoutEffect(() => {
    if (!opened) return
    const at = settled(true, (bar) => { const button = bar.querySelector(opened === 'collab' ? '.cast-friend' : `[data-tool=${opened}]`); return button && middle(button) })
    if (at) onCard(Math.round(at))
  }, [opened, shift, area, names, cast.length])

  // a press elsewhere closes what the bar opened, and so does Esc; while something is dragged on the stage it steps aside
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const at = e.target as Element
      if (at.closest?.('.stage-bar')) return
      setPopup(null); if (e.pointerType === 'touch') setNear(false)
      if (!at.closest?.('.placed, .handle')) return
      const from = { x: e.clientX, y: e.clientY }
      const move = (m: PointerEvent) => { if (Math.hypot(m.clientX - from.x, m.clientY - from.y) > 4) setAside(true) }
      const end = () => { setAside(false); removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true) }
      addEventListener('pointermove', move, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true)
    }
    addEventListener('pointerdown', down, true)
    return () => { removeEventListener('pointerdown', down, true); clearTimeout(timer.current) }
  }, [])
  useEffect(() => { if (asked && !popup) setPopup(null) }, [asked, popup])
  useEffect(() => {
    if (!popup) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); shut() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [!!popup])

  const at = useRef({ x: 0, y: 0 })
  const enter = (e: RPointerEvent) => {
    if (e.pointerType === 'touch') return
    over.current = true; clearTimeout(timer.current)
    if (!e.buttons) timer.current = window.setTimeout(() => spread(document.elementFromPoint(at.current.x, at.current.y)), OPEN_AFTER)
  }
  const left = () => { over.current = false; clearTimeout(timer.current); timer.current = window.setTimeout(() => setNear(false), CLOSE_AFTER) }
  const leave = (e: RPointerEvent) => { if (e.pointerType !== 'touch') left() }
  // a menu that goes away under the pointer takes the news of its leaving with it: the next move tells
  useEffect(() => {
    if (!near) return
    const move = (e: PointerEvent) => { if (over.current && !card.current?.contains(e.target as Node)) left() }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [near])
  /** the menu closes; the keyboard goes back to the face it was opened from */
  const shut = () => { const on = document.activeElement; if (on?.matches('.sb-popup *') && on.matches(':focus-visible')) on.closest('.sb-at')?.querySelector('button')?.focus(); setPopup(null) }
  // one thing open at a time: a card would lie over the menu
  const toggle = (next: NonNullable<Popup>) => { if (opened) ui.setPop(null); setPopup((now) => now && now.of === next.of && (now.of === 'more' || (next.of === 'character' && now.id === next.id)) ? null : next) }
  const live = (c: CharacterItem) => conv.speaking?.who === c.id ? 's-speaking' : conv.waiting === c.id ? 's-yours' : conv.thinking === c.id ? 's-thinking' : ''

  return <div ref={root} className={`stage-bar names-${names}${open ? ' open' : ''}${tight ? ' tight' : ''}${aside ? ' aside' : ''}`} style={{ top, '--shift': shift + 'px' } as CSSProperties}
    onPointerDown={(e) => { e.stopPropagation(); touch.current = e.pointerType === 'touch' }}
    onFocus={(e) => { if (card.current?.contains(e.target) && e.target.matches(':focus-visible')) spread(e.target) }}
    onBlur={(e) => { if (e.currentTarget.contains(e.relatedTarget)) return; if (e.relatedTarget) setPopup(null); if (!over.current) setNear(false) }}
    // a finger has no way to rest on it: the first tap spreads it, the next one does what it says
    onClickCapture={(e) => { if (open || e.detail === 0 || !card.current?.contains(e.target as Node)) return; if (touch.current) { e.preventDefault(); e.stopPropagation() } spread(e.target as Element) }}>
    <div ref={card} className="sb-card" onPointerEnter={(e) => { at.current = { x: e.clientX, y: e.clientY }; enter(e) }} onPointerMove={(e) => { at.current = { x: e.clientX, y: e.clientY } }} onPointerLeave={leave}>
      <div className="sb-cast" role="group" aria-label={tr("角色列表")}>
        {!cast.length && <p className="hint">{tr("还没有角色")}</p>}
        {shown.map((c) => <div className="sb-at" key={c.id}>
          <button className={`sb-cell actor-select${selected === c.id ? ' selected' : ''}${c.hidden ? ' away' : ''}`} aria-expanded={popup?.of === 'character' && popup.id === c.id} title={names === 'none' ? `${c.name} · ${doing(c, conv)}` : undefined} aria-label={`${c.name} · ${doing(c, conv)}${c.muted ? ' · ' + tr("静音") : ''}`}
            onClick={() => { store.select(c.id); toggle({ of: 'character', id: c.id }) }} onContextMenu={(e) => { e.preventDefault(); if (opened) ui.setPop(null); setPopup({ of: 'character', id: c.id }) }}>
            <Face c={c} live={live(c)} /><Name title={c.name} note={doing(c, conv)} tone={live(c)} />
          </button>
          {popup?.of === 'character' && popup.id === c.id && <CharacterMenu c={c} state={doing(c, conv)} onDone={shut} />}
        </div>)}
        {rest.length > 0 && <div className="sb-at">
          <button className="sb-cell sb-more" aria-expanded={popup?.of === 'more'} aria-label={`${tr('更多')} +${rest.length}`} onClick={() => toggle({ of: 'more' })}>
            <span className={`face ${rest.map(live).find(Boolean) ?? ''}`}><em>+{rest.length}</em></span><Name title={tr('更多')} />
          </button>
          {popup?.of === 'more' && <div className="sb-popup card" id="stage-cast-list">{rest.map((c) => <ActorRow key={c.id} c={c} conv={conv} selected={selected === c.id} />)}</div>}
        </div>}
        {/* 好友联播 is a way onto the stage: a friend's character comes on as one of the cast */}
        {onFriend && <button className={`sb-cell cast-friend${friendOn ? ' on' : ''}`} title={names === 'all' ? undefined : tr('请朋友上台')} onClick={() => { setPopup(null); onFriend() }}>
          <span className="face"><Users size={16} /><FriendState /></span><Name title={tr('请朋友上台')} />
        </button>}
      </div>
      {guide && <button className={`sb-guide${guideOpen ? ' on' : ''}`} aria-expanded={guideOpen} aria-label={`${tr('开播')} ${steps}/3`} onClick={() => setGuideOpen(!guideOpen)}><i style={{ '--done': steps / 3 } as CSSProperties} /><b>{tr('开播')}</b> <span className="num">{steps}/3</span></button>}
      <i className="sb-line" />
      <Rail onUse={() => setPopup(null)} />
    </div>
    {/* kept while closed: it counts the steps as they are done */}
    {guide && <div className="sb-steps card cast-guide" hidden={!guideOpen || !!popup || !!opened}>{guide(setSteps)}</div>}
  </div>
}

function Name({ title, note, tone = '' }: { title: string; note?: string; tone?: string }) {
  return <span className="sb-name"><span><b>{title}</b>{note !== undefined && <small className={tone}>{note}</small>}</span></span>
}

function Face({ c, live }: { c: CharacterItem; live: string }) {
  const { src, close, failed } = useFace(c)
  return <span className={`face ${live}`}>
    {src ? <span className={`pic${close ? ' close' : ''}`}><img src={src} alt="" draggable={false} onError={failed} /></span> : <em style={{ background: c.color }}>{[...c.name][0]}</em>}
    {c.hidden ? <i className="mark"><EyeOff size={10} /></i> : c.muted ? <i className="mark"><VolumeX size={10} /></i> : (live === 's-speaking' || live === 's-thinking') && <i className={`mark ${live}`}><b /><b /><b /></i>}
  </span>
}

function CharacterMenu({ c, state, onDone }: { c: CharacterItem; state: string; onDone: () => void }) {
  const run = (act: () => void) => () => { act(); onDone() }
  return <div className="sb-popup card" role="group" aria-label={c.name}>
    <header><b>{c.name}</b><small>{state}</small></header>
    {c.lines === 'ai' && <button className="item" onClick={run(() => talk.nextUp(c.id))}><StepForward size={15} />{tr("让 {0} 接着说", c.name)}</button>}
    <button className="item" onClick={run(() => store.patch(c.id, { muted: !c.muted }))}>{c.muted ? <Volume2 size={15} /> : <VolumeX size={15} />}{c.muted ? tr("取消静音") : tr("静音")}</button>
    <button className="item" onClick={run(() => store.patch(c.id, { hidden: !c.hidden }))}>{c.hidden ? <Eye size={15} /> : <EyeOff size={15} />}{c.hidden ? tr("显示") : tr("隐藏")}</button>
  </div>
}
