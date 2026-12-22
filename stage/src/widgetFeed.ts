// What the 直播素材 show right now (widgets.ts): the room's last lines, the thanks on show and the ones waiting, how far
// each goal and countdown is. The editor is the one that knows; its output window is sent every change (link.ts), and a
// recording takes each down (tape.ts). Times are the clock's (Date.now()), so all three agree on them.
import { useSyncExternalStore } from 'react'
import { chatState, isBlocked, onAudienceEvent, onAudienceMessage, onChatState, type AudienceEvent } from './danmaku'
import { getLocale, tr } from './i18n'
import { isOutput, onMsg, outputOpen, post } from './link'
import { store } from './scene'
import { tierOf, type GoalOf, type Tier, type WidgetItem } from './widgets'

export type ChatLine = { id: string; user: string; text: string; at: number }
/** gift: what was given, said; note: the words that came with it; tier: which picture goes with it */
export type Thanks = { id: string; user: string; gift: string; note: string; tier: Tier; at: number; until: number }
/** ends: when it runs out, null while it stands; left: seconds left while it stands */
export type Timer = { ends: number | null; left: number }
export type Live = { chat: readonly ChatLine[]; alert: Thanks | null; goals: Readonly<Record<string, number>>; timers: Readonly<Record<string, Timer>> }

const KEPT = 'livliv-stage:goals', LINES = 20, WAITING = 100
export const NOTHING: Live = { chat: [], alert: null, goals: {}, timers: {} }
/** goals go on where they were after a restart in the middle of a stream */
function keptGoals(): Record<string, number> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEPT) || '{}')
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([k, n]) => k.length <= 64 && k !== '__proto__' && Number.isSafeInteger(n) && n >= 0).slice(-64)) : {}
  } catch { return {} }
}
let live: Live = isOutput ? NOTHING : { ...NOTHING, goals: keptGoals() }
const subs = new Set<() => void>()
export const liveNow = () => live
export const onLive = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useLive = () => useSyncExternalStore(onLive, liveNow)
function set(change: Partial<Live>) {
  live = { ...live, ...change }
  if (!isOutput && outputOpen()) post({ t: 'widgets', live })
  subs.forEach((f) => f())
}

// ---------------------------------------------------------------- goals and countdowns

export function setGoal(key: string, count: number) {
  const goals = { ...live.goals, [key]: Math.max(0, Math.min(1e9, Math.round(count) || 0)) }
  try { localStorage.setItem(KEPT, JSON.stringify(goals)) } catch { /* kept for this session */ }
  set({ goals })
}
export const leftOf = (timer: Timer | undefined, secs: number, now: number) => !timer ? secs : timer.ends === null ? timer.left : Math.max(0, (timer.ends - now) / 1000)
export const running = (timer: Timer | undefined, now: number) => !!timer && timer.ends !== null && timer.ends > now
/** starts it, or goes on where it stood; from the top once it has run out */
export function startTimer(key: string, secs: number, now = Date.now()) {
  const left = leftOf(live.timers[key], secs, now) || secs
  set({ timers: { ...live.timers, [key]: { ends: now + left * 1000, left } } })
}
export function pauseTimer(key: string, now = Date.now()) {
  const timer = live.timers[key]
  if (timer) set({ timers: { ...live.timers, [key]: { ends: null, left: leftOf(timer, 0, now) } } })
}
export function resetTimer(key: string) { const timers = { ...live.timers }; delete timers[key]; set({ timers }) }

// ---------------------------------------------------------------- thanks

type Gift = { id: string; user: string; from: AudienceEvent['from']; note: string; kind: AudienceEvent['kind']; count: number }
/** what was given, in its platform's words; a pretend one in the streamer's likely platform's */
export function giftWords(g: Pick<Gift, 'from' | 'kind' | 'count'>) {
  const bilibili = g.from === 'bilibili' || g.from === 'blivechat' || (g.from === 'test' && getLocale() === 'zh-Hans')
  if (g.kind === 'cheer') return bilibili ? tr('{0} 电池', g.count) : tr('{0} Bits', g.count)
  if (g.kind === 'gift') return tr('送出 {0} 个订阅', g.count)
  return bilibili ? tr('上舰') : tr('订阅')
}
/** waiting to be thanked: the same viewer giving the same again while they wait is thanked once, for all of it */
export function queueGift(waiting: Gift[], g: Gift) {
  const same = waiting.find((w) => w.user === g.user && w.kind === g.kind && w.from === g.from)
  if (same) { if (g.kind !== 'sub') same.count += g.count; same.note = g.note || same.note; same.id = g.id } else if (waiting.length < WAITING) waiting.push(g)
}
/** a long queue goes by faster, so nobody is thanked minutes late; a big gift's picture stays a little longer */
export const showFor = (secs: number, behind: number, big = false) => behind > 5 ? Math.max(2, secs / 2) : big ? secs * 1.4 : secs

const waiting: Gift[] = []
let timer = 0
const widgets = () => store.project().scenes.flatMap((s) => s.items).filter((i): i is WidgetItem => i.kind === 'widget')
const alertNow = () => [...store.get().items, ...widgets()].find((i): i is WidgetItem & { type: 'alert' } => i.kind === 'widget' && i.type === 'alert' && !i.hidden)
function next() {
  timer = 0
  const item = alertNow(), g = item && waiting.shift()
  if (!item || !g) { waiting.length = 0; if (live.alert) set({ alert: null }); return }
  // by all of it: what one viewer gave again while waiting is one gift (queueGift)
  const now = Date.now(), tier = tierOf(g, item.big), secs = showFor(item.secs, waiting.length, tier === 1 && !!item.art?.[1])
  set({ alert: { id: g.id, user: g.user, gift: giftWords(g), note: g.note, tier, at: now, until: now + secs * 1000 } })
  if (item.volume) void ring(item.volume)
  // a breath between two, the one before gone
  timer = window.setTimeout(next, secs * 1000 + 350)
}

/** a small bell, made here: three notes going up */
let bell: Promise<Blob> | null = null
function makeBell() {
  const rate = 44_100, g = new OfflineAudioContext(1, Math.round(rate * 1.4), rate)
  for (const [i, hz] of [783.99, 987.77, 1318.51].entries()) for (const [times, loud] of [[1, .32], [2.01, .07]]) {
    const tone = g.createOscillator(), gain = g.createGain(), at = i * .11
    tone.frequency.value = hz * times; tone.connect(gain); gain.connect(g.destination)
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(loud, at + .008); gain.gain.exponentialRampToValueAtTime(.0001, at + .95)
    tone.start(at); tone.stop(at + 1)
  }
  return g.startRendering().then((buffer) => {
    const pcm = buffer.getChannelData(0), out = new DataView(new ArrayBuffer(44 + pcm.length * 2)), text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)))
    text(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true)
    out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, pcm.length * 2, true)
    pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true))
    return new Blob([out.buffer], { type: 'audio/wav' })
  })
}
export type Rung = { blob: Blob; at: number; volume: number }
const ears = new Set<(r: Rung) => void>()
export const onRung = (f: (r: Rung) => void) => { ears.add(f); return () => { ears.delete(f) } }
async function ring(volume: number) {
  try {
    const blob = await (bell ??= makeBell()), url = URL.createObjectURL(blob), audio = new Audio(url)
    audio.volume = volume; audio.onended = audio.onerror = () => URL.revokeObjectURL(url)
    await audio.play()
    ears.forEach((f) => f({ blob, at: performance.now(), volume }))
  } catch (error) { console.warn('The gift sound did not play', error) }
}

// ---------------------------------------------------------------- the room

/** the editor (App mounts it once): the room's lines and gifts come in, the output window is kept up to date */
export function connectWidgets() {
  if (isOutput) return () => {}
  const offs = [
    onAudienceMessage((m) => {
      // a command is for the stage, not for the viewers
      if (m.text.normalize('NFKC').startsWith('!')) return
      // the words of a paid message may come after the gift itself (Twitch) or before it (Bilibili, below)
      const late = waiting.find((g) => g.id === m.id)
      if (late) late.note = m.text
      const alert = live.alert?.id === m.id ? { ...live.alert, note: m.text } : live.alert
      set({ alert, chat: [...live.chat, { id: m.id, user: m.user, text: m.text, at: m.at }].slice(-LINES) })
    }),
    onAudienceEvent((e) => {
      const count = e.kind === 'cheer' ? e.bits : e.kind === 'gift' ? e.count : 1, of: GoalOf = e.kind === 'cheer' ? 'cheer' : 'sub'
      // a pretend gift is thanked, not counted
      if (e.from !== 'test') for (const key of new Set(widgets().flatMap((w) => w.type === 'goal' && w.of === of ? [w.key] : []))) setGoal(key, (live.goals[key] ?? 0) + count)
      if (!alertNow()) return
      queueGift(waiting, { id: e.id, user: e.user, from: e.from, kind: e.kind, count, note: live.chat.find((l) => l.id === e.id)?.text ?? '' })
      if (!timer) next()
    }),
    // a viewer blocked just now is taken off the picture too
    onChatState(() => {
      if (live.chat.some((l) => isBlocked(l.user))) set({ chat: live.chat.filter((l) => !isBlocked(l.user)) })
      for (let i = waiting.length; i--;) if (isBlocked(waiting[i].user)) waiting.splice(i, 1)
      if (live.alert && isBlocked(live.alert.user)) { clearTimeout(timer); next() }
    }),
    onMsg((m) => { if (m.t === 'hello') post({ t: 'widgets', live }) }),
  ]
  return () => { offs.forEach((off) => off()); clearTimeout(timer); timer = 0; waiting.length = 0; live = { ...live, chat: [], alert: null } }
}
/** clears the lines on the picture */
export const clearLines = () => set({ chat: [] })
export const roomOn = () => chatState().status === 'on'

if (isOutput) onMsg((m) => { if (m.t === 'widgets') { live = m.live as Live; subs.forEach((f) => f()) } })
