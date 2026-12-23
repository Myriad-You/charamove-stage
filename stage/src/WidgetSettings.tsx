// The right panel for one of the 直播素材: what it says, how big, how it looks, and its own controls (a countdown's start,
// a goal's count, a pretend gift, the lines of a schedule, the next song).
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { simulate } from './danmaku'
import { GiftArt } from './GiftArt'
import { tr } from './i18n'
import { Section, Seg, Slider, Switch } from './controls'
import { clearLines, leftOf, pauseTimer, resetTimer, running, setGoal, startTimer, useLive } from './widgetFeed'
import { store } from './scene'
import { ui } from './shell/ui'
import { clock, LOOKS, readLook, SLOTS_MOST, songFrom, SONGS_MOST, WIDGET_LABEL, type Look, type Slot, type WidgetItem } from './widgets'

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

const none = (line: string | Slot) => typeof line === 'string' ? !line.trim() : !line.when.trim() && !line.what.trim()
/** the lines there are and an empty one to write the next in, until there are `most` */
const withNext = <T extends string | Slot>(lines: readonly T[], empty: T, most: number) => lines.length < most && (!lines.length || !none(lines.at(-1)!)) ? [...lines, empty] : [...lines]
/** without the empty ones at the end: they are only there to be written in */
const written = <T extends string | Slot>(lines: readonly T[]) => lines.slice(0, lines.findLastIndex((l) => !none(l)) + 1)
/** the title or the lines of a list, written to it in every scene it is in: the week, and the songs, are the same in all */
const writeLines = (it: WidgetItem, lines: { title: string } | { slots: Slot[] } | { songs?: string[]; at: number }, step: string) => store.patchAll((i) => i.kind === 'widget' && i.type === it.type && i.key === it.key ? { ...i, ...lines } as WidgetItem : i, `${it.id}:${step}`)
const Remove = ({ n, off, onClick }: { n: number; off: boolean; onClick: () => void }) => <button className="icon" disabled={off} aria-label={tr('删掉第 {0} 行', n)} title={tr('删掉第 {0} 行', n)} onClick={onClick}><X size={14} /></button>

function Slots({ it }: { it: WidgetItem & { type: 'schedule' } }) {
  const { slots } = it, lines = withNext<Slot>(slots, { when: '', what: '' }, SLOTS_MOST)
  const write = (at: number, p: Partial<Slot>) => writeLines(it, { slots: written(lines.map((s, i) => i === at ? { ...s, ...p } : s)) }, `write ${at}`)
  return <div className="widget-lines slots" role="group" aria-label={tr('每一场')}>{lines.map((s, i) => <div key={i}>
    <input value={s.when} maxLength={30} placeholder={tr('周三 20:00')} aria-label={tr('第 {0} 行：什么时候', i + 1)} onChange={(e) => write(i, { when: e.target.value })} />
    <input value={s.what} maxLength={60} placeholder={tr('播什么')} aria-label={tr('第 {0} 行：播什么', i + 1)} onChange={(e) => write(i, { what: e.target.value })} />
    <Remove n={i + 1} off={i >= slots.length} onClick={() => writeLines(it, { slots: written(slots.filter((_, j) => j !== i)) }, `remove from ${slots.length}`)} />
  </div>)}</div>
}

function Songs({ it }: { it: WidgetItem & { type: 'songs' } }) {
  const { songs } = it, at = Math.min(it.at, songs.length), lines = withNext(songs, '', SONGS_MOST)
  // the one on now is the first with words from its place on, as on the stage
  const on = songs.findIndex((s, i) => i >= at && !none(s)), done = on < 0, last = songFrom(songs, done ? songs.length : on, -1)
  const go = (to: number) => { if (to !== it.at) writeLines(it, { at: to }, `go ${to}`) }
  const write = (i: number, text: string) => writeLines(it, { songs: written(lines.map((s, j) => i === j ? text : s)), at }, `write ${i}`)
  /** a list copied from elsewhere: a song for each line of it */
  const paste = (i: number, text: string) => {
    const many = text.split(/[\r\n]+/).map((s) => [...s.trim()].slice(0, 60).join('')).filter(Boolean)
    if (many.length < 2) return false
    // after the song in that line, or in its place when it is empty
    const from = i + (none(lines[i]) ? 0 : 1), after = songs.slice(i + 1), left = SONGS_MOST - from - after.length, all = [...lines.slice(0, from), ...many.slice(0, left), ...after]
    if (many.length > left) ui.say(tr('最多 {0} 首，后面的没放进来', SONGS_MOST))
    writeLines(it, { songs: written(all), at: i < at ? at + all.length - songs.length : at }, `paste ${all.length}`)
    return true
  }
  return <>
    <div className="row"><button disabled={done ? !songs.length : last === on} onClick={() => go(last)}>{tr('上一首')}</button><button className="primary" disabled={done} onClick={() => go(songFrom(songs, on, 1))}>{tr('下一首')}</button><button disabled={!at} onClick={() => go(0)}>{tr('从头开始')}</button><button disabled={!songs.length} onClick={() => writeLines(it, { songs: [], at: 0 }, 'clear')}>{tr('清空歌单')}</button></div>
    <div className="widget-lines" role="group" aria-label={tr('歌单')}>{lines.map((s, i) => <div key={i}>
      <button className={`num${i === on ? ' on' : ''}`} disabled={none(s)} aria-pressed={i === on} aria-label={tr('唱到第 {0} 行', i + 1)} title={tr('唱到第 {0} 行', i + 1)} onClick={() => go(i)}>{i === on ? '♪' : lines.slice(0, i).filter((l) => !none(l)).length + 1}</button>
      <input value={s} maxLength={60} placeholder={tr('歌名')} aria-label={tr('第 {0} 行：歌名', i + 1)} onChange={(e) => write(i, e.target.value)} onPaste={(e) => { if (paste(i, e.clipboardData.getData('text'))) e.preventDefault() }} />
      <Remove n={i + 1} off={i >= songs.length} onClick={() => writeLines(it, { songs: written(songs.filter((_, j) => j !== i)), at: i < at ? at - 1 : at }, `remove from ${songs.length}`)} />
    </div>)}</div>
    <p className="hint">{tr('可以一次粘贴好几行，一行一首')}</p>
  </>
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
      {it.type === 'clock' && <Switch label={tr('显示日期')} on={it.date} set={(date) => patch({ date })} />}
      {it.type === 'schedule' && <><Text label="标题" value={it.title} set={(title) => writeLines(it, { title }, 'title')} /><Slots it={it} /></>}
      {it.type === 'songs' && <><Text label="标题" value={it.title} set={(title) => writeLines(it, { title }, 'title')} /><Songs it={it} /></>}
    </Section>
    <Section title={tr('样式')}>
      <div className="looks">{LOOKS.map((l) => <button key={l.id} className={`look${JSON.stringify(l.look) === JSON.stringify(it.look) ? ' on' : ''}`} onClick={() => patch({ look: l.look })}><i style={{ background: l.look.shape === 'none' ? '#6f6a63' : l.look.bg, borderColor: l.look.line }}><b style={{ color: l.look.accent }}>Aa</b></i><span>{tr(l.label)}</span></button>)}</div>
      {(it.type === 'chat' || it.type === 'alert' || it.type === 'schedule' || it.type === 'songs') && <Slider label={tr('字号')} value={it.size} min={16} max={96} show={String(it.size)} set={(size) => patch({ size })} />}
      <div className="widget-colours">{([['bg', '底色'], ['ink', '文字'], ['accent', '强调'], ['line', '边框']] as const).map(([key, label]) => <label key={key}><input type="color" value={it.look[key]} onChange={(e) => look({ [key]: e.target.value })} />{tr(label)}</label>)}</div>
      <Switch label={tr('显示底框')} on={it.look.shape !== 'none'} set={(on) => look(on ? { shape: 'box', alpha: .92 } : { shape: 'none' })} />
      {it.look.shape !== 'none' && <Slider label={tr('底色浓度')} value={it.look.alpha} min={.5} max={1} step={.02} show={`${Math.round(it.look.alpha * 100)}%`} set={(alpha) => look({ alpha })} />}
    </Section>
  </>
}
