// The right panel for one of the 直播素材: what it says, how big, how it looks, and its own controls (a countdown's start,
// a goal's count, a pretend gift).
import { useEffect, useState } from 'react'
import { simulate } from './danmaku'
import { GiftArt } from './GiftArt'
import { tr } from './i18n'
import { Section, Seg, Slider, Switch } from './controls'
import { clearLines, leftOf, pauseTimer, resetTimer, running, setGoal, startTimer, useLive } from './widgetFeed'
import { clock, LOOKS, readLook, WIDGET_LABEL, type Look, type WidgetItem } from './widgets'

type Patch = (p: Partial<WidgetItem>) => void
const Text = ({ label, value, set }: { label: string; value: string; set: (v: string) => void }) =>
  <label className="field"><span>{tr(label)}</span><input value={value} maxLength={60} onChange={(e) => set(e.target.value)} /></label>
/** a number typed freely and taken when it makes sense */
function Count({ label, value, min, max, set }: { label: string; value: number; min: number; max: number; set: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const take = () => { const n = Math.round(Number(draft)); if (draft.trim() && Number.isFinite(n) && n >= min && n <= max) set(n); else setDraft(String(value)) }
  return <label className="field"><span>{tr(label)}</span><input inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={take} onKeyDown={(e) => { if (e.key === 'Enter') take() }} /></label>
}

function Timer({ it }: { it: WidgetItem & { type: 'countdown' } }) {
  const live = useLive(), [now, setNow] = useState(Date.now()), timer = live.timers[it.key], on = running(timer, now)
  useEffect(() => { setNow(Date.now()); if (!on) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [on, timer])
  return <div className="row widget-timer"><b className="num">{clock(leftOf(timer, it.secs, now))}</b>
    <button className="primary" onClick={() => on ? pauseTimer(it.key) : startTimer(it.key, it.secs)}>{on ? tr('暂停') : tr('开始')}</button>
    <button disabled={!timer} onClick={() => resetTimer(it.key)}>{tr('重来')}</button></div>
}

export function WidgetPanel({ it, patch }: { it: WidgetItem; patch: Patch }) {
  const live = useLive(), look = (p: Partial<Look>) => patch({ look: readLook({ ...it.look, ...p }, it.look) })
  return <>
    <Section title={WIDGET_LABEL[it.type]}>
      {it.type === 'chat' && <>
        <Slider label={tr('最多几行')} value={it.rows} min={1} max={20} show={String(it.rows)} set={(rows) => patch({ rows })} />
        <Slider label={tr('每条停留')} value={it.stay} min={0} max={120} step={5} show={it.stay ? tr('{0} 秒', it.stay) : tr('一直留着')} set={(stay) => patch({ stay })} />
        <div className="row"><button onClick={() => simulate(tr('测试观众'), tr('晚上好！'))}>{tr('试一下')}</button><button disabled={!live.chat.length} onClick={clearLines}>{tr('清空画面上的弹幕')}</button></div>
      </>}
      {it.type === 'alert' && <>
        <Text label="感谢语（{name} 是观众名字）" value={it.words} set={(words) => patch({ words })} />
        <Slider label={tr('每次显示')} value={it.secs} min={2} max={20} show={tr('{0} 秒', it.secs)} set={(secs) => patch({ secs })} />
        <Slider label={tr('提示音')} value={it.volume} min={0} max={1} step={.05} show={it.volume ? `${Math.round(it.volume * 100)}%` : tr('关')} set={(volume) => patch({ volume })} />
        <GiftArt it={it} />
        {it.art && <Count label="多少电池 / Bits 起算大礼物" value={it.big} min={2} max={1e6} set={(big) => patch({ big })} />}
      </>}
      {it.type === 'goal' && <>
        <Text label="标题" value={it.title} set={(title) => patch({ title })} />
        <div className="field"><span>{tr('累计什么')}</span><Seg value={it.of} options={[{ id: 'cheer', label: '电池 / Bits' }, { id: 'sub', label: '上舰 / 订阅' }]} set={(of) => patch({ of })} /></div>
        <Count label="目标" value={it.target} min={1} max={1e8} set={(target) => patch({ target })} />
        <Count label="现在有" value={live.goals[it.key] ?? 0} min={0} max={1e9} set={(n) => setGoal(it.key, n)} />
      </>}
      {it.type === 'countdown' && <>
        <Timer it={it} />
        <Text label="标题" value={it.title} set={(title) => patch({ title })} />
        <Count label="时长（秒）" value={it.secs} min={1} max={86_400} set={(secs) => { patch({ secs }); resetTimer(it.key) }} />
        <Text label="到点后显示" value={it.done} set={(done) => patch({ done })} />
      </>}
    </Section>
    <Section title={tr('样式')}>
      <div className="looks">{LOOKS.map((l) => <button key={l.id} className={`look${JSON.stringify(l.look) === JSON.stringify(it.look) ? ' on' : ''}`} onClick={() => patch({ look: l.look })}><i style={{ background: l.look.shape === 'none' ? '#6f6a63' : l.look.bg, borderColor: l.look.line }}><b style={{ color: l.look.accent }}>Aa</b></i><span>{tr(l.label)}</span></button>)}</div>
      {(it.type === 'chat' || it.type === 'alert') && <Slider label={tr('字号')} value={it.size} min={16} max={96} show={String(it.size)} set={(size) => patch({ size })} />}
      <div className="widget-colours">{([['bg', '底色'], ['ink', '文字'], ['accent', '强调'], ['line', '边框']] as const).map(([key, label]) => <label key={key}><input type="color" value={it.look[key]} onChange={(e) => look({ [key]: e.target.value })} />{tr(label)}</label>)}</div>
      <Switch label={tr('显示底框')} on={it.look.shape !== 'none'} set={(on) => look(on ? { shape: 'box', alpha: .92 } : { shape: 'none' })} />
      {it.look.shape !== 'none' && <Slider label={tr('底色浓度')} value={it.look.alpha} min={.5} max={1} step={.02} show={`${Math.round(it.look.alpha * 100)}%`} set={(alpha) => look({ alpha })} />}
    </Section>
  </>
}
