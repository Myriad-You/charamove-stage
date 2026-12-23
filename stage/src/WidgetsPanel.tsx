// 直播素材 (the tool on the left), in three pages: the overlays, put on the stage one by one or the usual four in one go,
// with the look they all wear, picked or made from a few words; a whole set of scenes made from one line (KitMaker.tsx);
// one picture (PictureMaker.tsx). What is already there is restyled, not added twice.
import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, Check, Clock, Gift, ListMusic, MessageSquareText, Sparkles, Target, Timer, X } from 'lucide-react'
import { brainReady, useBrainConfig } from './brain'
import { tr } from './i18n'
import { openOutput, outputClear, outputOpen } from './link'
import { KitMaker } from './KitMaker'
import { useKit } from './kitMake'
import { PictureMaker } from './PictureMaker'
import { useMaking } from './pictureMake'
import { newWidget, store, useScene } from './scene'
import { ui, useUi } from './shell/ui'
import { LOOKS, SET, WIDGET_LABEL, WIDGETS, type Look, type Made, type WidgetItem, type WidgetType } from './widgets'
import { makeLook } from './widgetLook'

const isWidget = (i: { kind: string }): i is WidgetItem => i.kind === 'widget'
const swatch = (l: Look) => ({ background: l.shape === 'none' ? '#6f6a63' : l.bg, color: l.ink, borderColor: l.line, borderRadius: Math.min(14, l.radius + 2) })
/** what each is for, in a few words */
const KINDS = { chat: [MessageSquareText, '观众发的弹幕'], alert: [Gift, '有人送礼时弹出来'], goal: [Target, '离目标还差多少'], countdown: [Timer, '开播前倒数'], clock: [Clock, '现在几点'],
  schedule: [CalendarDays, '哪天播什么'], songs: [ListMusic, '今晚唱什么'] } as const satisfies Record<WidgetType, unknown>
const PAGES = [['one', '加小件'], ['set', '生成整套画面'], ['picture', '画一张图']] as const
/** the words made for each, over its own */
const said = (w: WidgetItem, m?: Made): Partial<WidgetItem> => !m ? {} : w.type === 'alert' ? (m.thanks ? { words: m.thanks } : {}) : w.type === 'goal' ? (m.goal ? { title: m.goal } : {})
  : w.type === 'countdown' ? { ...(m.soon ? { title: m.soon } : {}), ...(m.done ? { done: m.done } : {}) } : {}

/** a schedule or a song list another scene has already: this is that one, with its lines */
function theSame(type: WidgetType): Partial<WidgetItem> {
  const w = store.project().scenes.flatMap((s) => s.items).filter(isWidget).find((w) => w.type === type)
  return w?.type === 'schedule' ? { key: w.key, title: w.title, slots: w.slots } : w?.type === 'songs' ? { key: w.key, title: w.title, songs: w.songs, at: w.at } : {}
}

export function WidgetsPanel({ left, onClose, onSettings }: { left: number; onClose: () => void; onSettings: () => void }) {
  const { scene } = useScene(), brain = useBrainConfig(), there = scene.items.filter(isWidget)
  const [picked, setPicked] = useState<Made>({ look: there[0]?.look ?? LOOKS[0].look }), [style, setStyle] = useState(''), [error, setError] = useState('')
  const [busy, setBusy] = useState<AbortController | null>(null), [mine, setMine] = useState<Made | null>(null), [output, setOutput] = useState(outputOpen())
  const run = useRef<AbortController | null>(null)
  // a page with something going on, or with something to say, has a dot
  const page = useUi().materials, kit = useKit(), making = useMaking(), tabs = useId()
  const dots = { one: !!(busy || error), set: !!(kit.step || kit.error || kit.held.length || kit.sets.some((s) => s && 'error' in s && s.error !== tr('已取消'))), picture: !!(making.busy || making.error || making.held) }
  useEffect(() => () => run.current?.abort(), [])
  useEffect(() => { const timer = setInterval(() => setOutput(outputOpen()), 500); return () => clearInterval(timer) }, [])
  const wear = (made: Made) => {
    setPicked(made)
    // in every scene: one show, one look
    store.patchAll((i) => isWidget(i) ? { ...i, look: made.look, ...said(i, made) } as WidgetItem : i)
  }
  const add = (types: readonly WidgetType[]) => {
    const now = store.get(), items = types.map((type) => { const w = newWidget(now, type, look); return { ...w, ...said(w, picked), ...theSame(type) } as WidgetItem })
    if (items.length) store.add(...(items as [WidgetItem, ...WidgetItem[]]))
  }
  // the look the overlays on this scene have (a set from one line brings its own); with none, the one picked for new ones
  const look = there[0]?.look ?? picked.look
  const missing = SET.filter((type) => !there.some((w) => w.type === type)), ready = brain.kind !== 'demo' && brainReady(brain)
  const make = async () => {
    if (busy || !style.trim()) return
    const control = new AbortController(); run.current = control; setBusy(control); setError('')
    try { const made = await makeLook(brain, style, control.signal); if (!control.signal.aborted) { setMine(made); wear(made) } }
    catch (e) { if (!control.signal.aborted) { setError((e as Error).message); ui.sayFor('one', tr((e as Error).message)) } } finally { if (run.current === control) { run.current = null; setBusy(null) } }
  }
  const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b)
  const looks = [...(mine ? [{ id: 'mine', label: '生成的', made: mine }] : []), ...LOOKS.map((l) => ({ id: l.id, label: l.label, made: { look: l.look } as Made }))]
  return <div className="card popover add widgets-panel" style={{ left }} onPointerDown={(e) => e.stopPropagation()}>
    <header><span className="title">{tr('直播素材')}</span><button className="icon" data-close="true" aria-label={tr('关闭')} onClick={onClose}><X size={16} /></button></header>
    <div className="seg card-pages" role="tablist" aria-label={tr('直播素材')} onKeyDown={(e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault(); e.stopPropagation()
      const at = PAGES.findIndex(([id]) => id === page), to = e.key === 'Home' ? 0 : e.key === 'End' ? PAGES.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : PAGES.length - 1)) % PAGES.length
      ui.set({ materials: PAGES[to][0] }); (e.currentTarget.children[to] as HTMLElement).focus()
    }}>{PAGES.map(([id, label]) => <button key={id} id={`${tabs}-${id}`} role="tab" aria-selected={page === id} aria-controls={`${tabs}-${id}-page`} tabIndex={page === id ? 0 : -1}
      className={`${page === id ? 'on' : ''}${dots[id] && page !== id ? ' busy' : ''}`} onClick={() => ui.set({ materials: id })}>{tr(label)}</button>)}</div>
    {/* all three stay, so what is typed on one is there on coming back */}
    <div id={`${tabs}-one-page`} role="tabpanel" aria-labelledby={`${tabs}-one`} hidden={page !== 'one'}>
      <p className="hint">{tr('点一下就放到画面上，再拖到你想要的位置')}</p>
      <div className="widget-kinds">{WIDGETS.map((type) => { const own = there.find((w) => w.type === type), [Icon, what] = KINDS[type]
        return <button key={type} className={own ? 'on' : ''} title={own ? tr('去调整') : tr('添加')} onClick={() => { if (own) { store.select(own.id); onClose() } else add([type]) }}><Icon size={18} /><span><b>{tr(WIDGET_LABEL[type])}</b><small>{own ? tr('已放上，点这里调整') : tr(what)}</small></span>{own && <Check size={14} />}</button> })}</div>
      {missing.length > 0 && <button className="wide" onClick={() => { add(missing); ui.say(tr('直播素材已放到舞台上')) }}>{missing.length < SET.length ? tr('补齐常用的 {0} 样', missing.length) : tr('常用的四样一起放上')}</button>}
      {there.length > 0 && !output && <p className="hint">{tr('OBS 里还看不到：输出窗口没开')} <button className="link" onClick={() => openOutput(scene.width, scene.height, outputClear(store.project()))}>{tr('打开输出窗口')}</button></p>}
      <p className="label">{tr('全部素材的样式')}</p>
      <div className="looks">{looks.map(({ id, label, made }) => <button key={id} className={`look${same(made.look, look) ? ' on' : ''}`} aria-pressed={same(made.look, look)} onClick={() => wear(made)}>
        <i style={swatch(made.look)}><b style={{ color: made.look.accent }}>Aa</b></i><span>{tr(label)}</span></button>)}</div>
      <p className="hint">{tr('每个镜头里的素材一起换。只想改其中一个，点它，在右边改')}</p>
      <div className="row"><input value={style} maxLength={300} placeholder={tr('比如：安静的深海，发光的水母')} aria-label={tr('描述你想要的风格，比如：深海、安静、发光的水母')} onChange={(e) => setStyle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && ready) void make() }} />
        {busy ? <button onClick={() => { busy.abort(); run.current = null; setBusy(null) }}>{tr('取消')}</button> : <button disabled={!style.trim() || !ready} onClick={() => void make()}><Sparkles size={14} />{tr('生成样式')}</button>}</div>
      {busy && <p className="hint" role="status">{tr('正在生成…')}</p>}
      {error && <p className="hint error" role="alert">{tr(error)}</p>}
      {!ready && <p className="hint">{tr('生成样式要用文字模型')} <button className="link" onClick={onSettings}>{tr('去设置')}</button></p>}
    </div>
    <div id={`${tabs}-set-page`} role="tabpanel" aria-labelledby={`${tabs}-set`} hidden={page !== 'set'}><KitMaker brain={brain} onSettings={onSettings} /></div>
    <div id={`${tabs}-picture-page`} role="tabpanel" aria-labelledby={`${tabs}-picture`} hidden={page !== 'picture'}><PictureMaker brain={brain} look={look} onSettings={onSettings} /></div>
  </div>
}
