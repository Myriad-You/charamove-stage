// 直播素材 (the tool on the left): a whole set of scenes made from one line (KitMaker.tsx); a look for the overlays, picked
// or made from a few words, and the set put on the stage in one go or one by one. What is already there is restyled, not
// added twice.
import { useEffect, useRef, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { brainReady, useBrainConfig } from './brain'
import { tr } from './i18n'
import { openOutput, outputClear, outputOpen } from './link'
import { KitMaker } from './KitMaker'
import { PictureMaker } from './PictureMaker'
import { newWidget, store, useScene } from './scene'
import { ui } from './shell/ui'
import { LOOKS, SET, WIDGET_LABEL, WIDGETS, type Look, type Made, type WidgetItem, type WidgetType } from './widgets'
import { makeLook } from './widgetLook'

const isWidget = (i: { kind: string }): i is WidgetItem => i.kind === 'widget'
const swatch = (l: Look) => ({ background: l.shape === 'none' ? '#6f6a63' : l.bg, color: l.ink, borderColor: l.line, borderRadius: Math.min(14, l.radius + 2) })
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
    catch (e) { if (!control.signal.aborted) setError((e as Error).message) } finally { if (run.current === control) { run.current = null; setBusy(null) } }
  }
  const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b)
  const looks = [...(mine ? [{ id: 'mine', label: '生成的', made: mine }] : []), ...LOOKS.map((l) => ({ id: l.id, label: l.label, made: { look: l.look } as Made }))]
  return <div className="card popover add widgets-panel" style={{ left }} onPointerDown={(e) => e.stopPropagation()}>
    <header><span className="title">{tr('直播素材')}</span><button className="icon" data-close="true" aria-label={tr('关闭')} onClick={onClose}><X size={16} /></button></header>
    <p className="label first">{tr('一句话生成整套')}</p>
    <KitMaker brain={brain} onSettings={onSettings} />
    <p className="label">{tr('样式')}</p>
    <div className="looks">{looks.map(({ id, label, made }) => <button key={id} className={`look${same(made.look, look) ? ' on' : ''}`} aria-pressed={same(made.look, look)} onClick={() => wear(made)}>
      <i style={swatch(made.look)}><b style={{ color: made.look.accent }}>Aa</b></i><span>{tr(label)}</span></button>)}</div>
    <div className="row"><input value={style} maxLength={300} placeholder={tr('描述你想要的风格，比如：深海、安静、发光的水母')} aria-label={tr('描述你想要的风格，比如：深海、安静、发光的水母')} onChange={(e) => setStyle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && ready) void make() }} />
      {busy ? <button onClick={() => { busy.abort(); run.current = null; setBusy(null) }}>{tr('取消')}</button> : <button disabled={!style.trim() || !ready} onClick={() => void make()}><Sparkles size={14} />{tr('生成样式')}</button>}</div>
    {busy && <p className="hint" role="status">{tr('正在生成…')}</p>}
    {error && <p className="hint error" role="alert">{tr(error)}</p>}
    {!ready && <p className="hint">{tr('生成样式要用文字模型')} <button className="link" onClick={onSettings}>{tr('去设置')}</button></p>}
    <p className="label">{tr('放到舞台上')}</p>
    <div className="widget-kinds">{WIDGETS.map((type) => { const own = there.find((w) => w.type === type)
      return <button key={type} className={own ? 'on' : ''} onClick={() => { if (own) { store.select(own.id); onClose() } else add([type]) }}>{tr(WIDGET_LABEL[type])}<small>{own ? tr('去调整') : tr('添加')}</small></button> })}</div>
    <button className="primary wide" disabled={!missing.length} onClick={() => { add(missing); ui.say(tr('直播素材已放到舞台上')) }}>{!missing.length ? tr('整套都在舞台上了') : there.length ? tr('补齐其余 {0} 个', missing.length) : tr('整套放到舞台上')}</button>
    <p className="label">{tr('画背景和贴图')}</p>
    <PictureMaker brain={brain} look={look} />
    {there.length > 0 && !output && <p className="hint">{tr('OBS 里还看不到：输出窗口没开')} <button className="link" onClick={() => openOutput(scene.width, scene.height, outputClear(store.project()))}>{tr('打开输出窗口')}</button></p>}
  </div>
}
