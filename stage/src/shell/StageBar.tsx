// The bar over the stage (a wide window): who is on the stage and what each is doing, and the tools that add things.
// At rest it is faces and icons alone, so the stage keeps the room; under the pointer it spreads out with the names.
// It spreads around the cell the pointer is on, which stays where it is, and the stage never changes size.
// A narrow window has the cast as a sheet instead (Cast.tsx).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { EyeOff, VolumeX } from 'lucide-react'
import { useConversation } from '../conversation'
import { store, useScene, type CharacterItem } from '../scene'
import { ActorRow, doing } from './Cast'
import { OntoStageButton } from './OntoStage'
import { Rail } from './Rail'
import { useFace } from './faces'
import { ui, useUi } from './ui'
import { getLocale, tr } from '../i18n'
import './stage-bar.css'

/** how long the pointer rests on the bar before it spreads, and stays off it before it closes */
const OPEN_AFTER = 90, CLOSE_AFTER = 320
/** the most characters that stand in the bar; with more, one place is 更多's, where the others are */
const MOST = 4
/** what stands in it takes this much, and less where it is tight: the tools and 角色, and a face's cell with the gap after it,
 *  with room on either side for what their names add (the longest language's), and the 开播 steps' button */
const WIDE = { tools: 406, cell: 59, guide: 122 }, TIGHT = { tools: 341, cell: 40, guide: 60 }

const middle = (e: Element) => { const box = e.getBoundingClientRect(); return box.x + box.width / 2 }

/** `top`: where it stands (App.tsx). `guide`: the 开播 steps, told where to say how many are done.
 *  `onCard`: the middle of the button a card opened from, for the card to stand under */
export function StageBar({ top, guide, onCard }: {
  top: number; guide: ((count: (done: number) => void) => ReactNode) | null; onCard: (x: number) => void
}) {
  const { scene, selected } = useScene(), conv = useConversation(), { pop } = useUi()
  const root = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false), [shift, setShift] = useState(0), [asked, setMore] = useState(false)
  const [guideOpen, setGuideOpen] = useState(true), [steps, setSteps] = useState(0)
  const [aside, setAside] = useState(false)
  const timer = useRef(0), over = useRef(false), keyed = useRef(false), touch = useRef(false)
  // a narrower bar: fewer faces
  const [area, setArea] = useState(1000), tight = area < 660, locale = getLocale()
  const cast = scene.items.filter((i): i is CharacterItem => i.kind === 'character')
  const size = tight ? TIGHT : WIDE, places = Math.min(MOST, Math.floor((area - size.tools - (guide ? size.guide : 0)) / size.cell))
  const shown = cast.length > places ? cast.slice(0, Math.max(0, places - 1)) : cast, rest = cast.slice(shown.length)
  const more = asked && rest.length > 0
  const opened = pop === 'add' || pop === 'widgets' || pop === 'sounds' || pop === 'collab' ? pop : null
  const open = near || more || !!opened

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

  // the names are measured again in their own font
  const [fonts, setFonts] = useState(false)
  useEffect(() => { void document.fonts.ready.then(() => setFonts(true)) }, [])
  useLayoutEffect(() => {
    const el = root.current!, measure = () => setArea(el.clientWidth)
    measure()
    const seen = new ResizeObserver(measure); seen.observe(el)
    return () => seen.disconnect()
  }, [])
  // the room the tools' and 角色's names take, for the transition
  useLayoutEffect(() => {
    for (const name of root.current!.querySelectorAll<HTMLElement>('.tool > span:last-child, .sb-add > .sb-name')) name.parentElement!.style.setProperty('--w', name.offsetWidth + 'px')
  }, [tight, locale, fonts])
  useEffect(() => setShift(0), [area])
  // a card opened from the bar, or from anywhere else, stands under its button
  useLayoutEffect(() => {
    if (!opened) return
    const at = settled(true, (bar) => { const button = bar.querySelector(`[data-tool=${opened === 'collab' ? 'add' : opened}]`); return button && middle(button) })
    if (at) onCard(Math.round(at))
  }, [opened, shift, area, cast.length])

  // a press elsewhere closes what the bar opened, and so does Esc; while something is dragged on the stage it steps aside
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const at = e.target as Element
      if (at.closest?.('.stage-bar')) return
      setMore(false); if (e.pointerType === 'touch') setNear(false)
      if (!at.closest?.('.placed, .handle')) return
      const from = { x: e.clientX, y: e.clientY }
      const move = (m: PointerEvent) => { if (Math.hypot(m.clientX - from.x, m.clientY - from.y) > 4) setAside(true) }
      const end = () => { setAside(false); removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true) }
      addEventListener('pointermove', move, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true)
    }
    addEventListener('pointerdown', down, true)
    return () => { removeEventListener('pointerdown', down, true); clearTimeout(timer.current) }
  }, [])
  useEffect(() => { if (asked && !more) setMore(false) }, [asked, more])
  useEffect(() => {
    if (!more) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); shut() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [more])

  const at = useRef({ x: 0, y: 0 })
  /** spreads it once the pointer has come to rest: under one on its way to a button, that button would move off */
  const resting = (e: RPointerEvent) => {
    if (e.pointerType === 'touch') return
    over.current = true; clearTimeout(timer.current); at.current = { x: e.clientX, y: e.clientY }
    if (!e.buttons) timer.current = window.setTimeout(() => spread(document.elementFromPoint(at.current.x, at.current.y)), OPEN_AFTER)
  }
  const moved = (e: RPointerEvent) => { if (!near && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > 2) resting(e) }
  // the pointer going doesn't close it on the keyboard that came to it by itself: that one's own leaving does (onBlur)
  const left = () => { over.current = false; clearTimeout(timer.current); timer.current = window.setTimeout(() => { if (!keyed.current || !card.current?.contains(document.activeElement)) setNear(false) }, CLOSE_AFTER) }
  const leave = (e: RPointerEvent) => { if (e.pointerType !== 'touch') left() }
  // a list that goes away under the pointer takes the news of its leaving with it: the next move tells
  useEffect(() => {
    if (!near) return
    const move = (e: PointerEvent) => { if (over.current && !card.current?.contains(e.target as Node)) left() }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [near])
  /** 更多's list closes; the keyboard goes back to its button */
  const shut = () => { const on = document.activeElement; if (on?.matches('.sb-popup *') && on.matches(':focus-visible')) on.closest('.sb-at')?.querySelector('button')?.focus(); setMore(false) }
  // one thing open at a time: a card would lie over the list, and over the toolbar of what is selected
  const alone = (list: boolean) => { if (opened) ui.setPop(null); setMore(list) }
  const live = (c: CharacterItem) => conv.speaking?.who === c.id ? 's-speaking' : conv.waiting === c.id ? 's-yours' : conv.thinking === c.id ? 's-thinking' : ''

  return <div ref={root} className={`stage-bar${open ? ' open' : ''}${tight ? ' tight' : ''}${aside ? ' aside' : ''}`} style={{ top, '--shift': shift + 'px' } as CSSProperties}
    onPointerDown={(e) => { e.stopPropagation(); keyed.current = false; touch.current = e.pointerType === 'touch' }}
    onFocus={(e) => { if (card.current?.contains(e.target) && e.target.matches(':focus-visible')) { keyed.current = !over.current; spread(e.target) } }}
    onBlur={(e) => { if (e.currentTarget.contains(e.relatedTarget)) return; if (e.relatedTarget) setMore(false); if (!over.current) setNear(false) }}
    // a finger has no way to rest on it: the first tap spreads it, the next one does what it says
    onClickCapture={(e) => { if (open || e.detail === 0 || !card.current?.contains(e.target as Node)) return; if (touch.current) { e.preventDefault(); e.stopPropagation() } spread(e.target as Element) }}>
    <div ref={card} className="sb-card" onPointerEnter={resting} onPointerMove={moved} onPointerLeave={leave}>
      <div className="sb-cast" role="group" aria-label={tr("角色列表")}>
        {!cast.length && <p className="hint">{tr("还没有角色")}</p>}
        {shown.map((c) => <div className="sb-at" key={c.id}>
          <button className={`sb-cell actor-select${selected === c.id ? ' selected' : ''}${c.hidden ? ' away' : ''}`} aria-pressed={selected === c.id} title={`${c.name} · ${doing(c, conv)}`} aria-label={`${c.name} · ${doing(c, conv)}${c.muted ? ' · ' + tr("静音") : ''}`}
            onClick={() => { alone(false); store.select(c.id) }}>
            <Face c={c} live={live(c)} /><span className="sb-name">{c.name}</span>
          </button>
        </div>)}
        {rest.length > 0 && <div className="sb-at">
          <button className="sb-cell sb-more" aria-expanded={more} aria-label={`${tr('更多')} +${rest.length}`} onClick={() => alone(!more)}>
            <span className={`face ${rest.map(live).find(Boolean) ?? ''}`}><em>+{rest.length}</em></span><span className="sb-name">{tr('更多')}</span>
          </button>
          {more && <div className="sb-popup card" id="stage-cast-list">{rest.map((c) => <ActorRow key={c.id} c={c} conv={conv} selected={selected === c.id} />)}</div>}
        </div>}
        <OntoStageButton onUse={() => setMore(false)} />
      </div>
      {guide && <button className={`sb-guide${guideOpen ? ' on' : ''}`} aria-expanded={guideOpen} aria-label={`${tr('开播')} ${steps}/3`} onClick={() => setGuideOpen(!guideOpen)}><i style={{ '--done': steps / 3 } as CSSProperties} /><b>{tr('开播')}</b> <span className="num">{steps}/3</span></button>}
      <i className="sb-line" />
      <Rail onUse={() => setMore(false)} />
    </div>
    {/* kept while closed: it counts the steps as they are done */}
    {guide && <div className="sb-steps card cast-guide" hidden={!guideOpen || more || !!opened}>{guide(setSteps)}</div>}
  </div>
}

function Face({ c, live }: { c: CharacterItem; live: string }) {
  const { src, close, failed } = useFace(c)
  return <span className={`face ${live}`}>
    {src ? <span className={`pic${close ? ' close' : ''}`}><img src={src} alt="" draggable={false} onError={failed} /></span> : <em style={{ background: c.color }}>{[...c.name][0]}</em>}
    {c.hidden ? <i className="mark"><EyeOff size={10} /></i> : c.muted ? <i className="mark"><VolumeX size={10} /></i> : (live === 's-speaking' || live === 's-thinking') && <i className={`mark ${live}`}><b /><b /><b /></i>}
  </span>
}
