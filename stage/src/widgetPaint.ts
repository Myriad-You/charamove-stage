// The 直播素材 drawn on a 2D canvas (widgets.ts), from what they show (widgetFeed.ts) and the clock alone: the editor, the
// output window (WidgetView.tsx) and a video (render.ts) draw the same picture for the same moment.
import { leftOf, running, type ChatLine, type Live, type Thanks } from './widgetFeed'
import { clock, type Look, type WidgetItem } from './widgets'

type G = CanvasRenderingContext2D
const IN = 260, OUT = 320  // ms: coming in, going out
const FAMILY: Record<Look['font'], string> = {
  sans: '', round: '"Hiragino Maru Gothic ProN","Yuanti SC","YouYuan","Arial Rounded MT Bold",', serif: '"Songti SC","SimSun","Hiragino Mincho ProN","Noto Serif CJK SC",Georgia,', hand: '"Kaiti SC","KaiTi","Klee One","Comic Sans MS",',
}
export const fontOf = (look: Look, size: number, weight: number, base: string) => `${weight} ${size}px ${FAMILY[look.font]}${base}`
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16} ${n >> 8 & 255} ${n & 255} / ${a})` }
const ease = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3

/** words broken to fit, at most `most` lines, the last one cut with … when there is more */
export function wrap(width: (s: string) => number, text: string, room: number, most: number): string[] {
  const out: string[] = []
  let line = ''
  // between ideographs anywhere; other words whole, unless one is longer than a line
  const tokens = (text.match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g) ?? []).flatMap((t) => width(t) > room ? [...t] : [t])
  for (const t of tokens) {
    if (line && width(line + t) > room) { out.push(line.trimEnd()); line = t.trim() ? t : '' } else if (line || t.trim()) line += t
  }
  if (line.trim()) out.push(line.trimEnd())
  if (out.length <= most) return out
  const kept = out.slice(0, most)
  let last = [...kept[most - 1]]
  while (last.length && width(last.join('') + '…') > room) last = last.slice(0, -1)
  kept[most - 1] = last.join('') + '…'
  return kept
}
/** on one line, cut with … */
const short = (g: G, text: string, room: number) => wrap((s) => g.measureText(s).width, text.replace(/\s+/g, ' '), room, 1)[0] ?? ''

/** words with an edge when there is nothing behind them */
function put(g: G, look: Look, text: string, x: number, y: number, colour: string, size: number) {
  if (look.shape === 'none') { g.lineJoin = 'round'; g.lineWidth = size * .17; g.strokeStyle = rgba(look.line, .82); g.strokeText(text, x, y) }
  g.fillStyle = colour; g.fillText(text, x, y)
}
function plate(g: G, look: Look, x: number, y: number, w: number, h: number) {
  if (look.shape === 'none') return
  const edge = 2, r = Math.min(look.shape === 'pill' ? 999 : look.radius, w / 2, h / 2)
  g.beginPath(); g.roundRect(x + edge / 2, y + edge / 2, w - edge, h - edge, r)
  g.fillStyle = rgba(look.bg, look.alpha); g.fill()
  g.lineWidth = edge; g.strokeStyle = look.line; g.stroke()
}

/** one piece of decoration, its middle at 0, 0 */
function piece(g: G, deco: Look['deco'], s: number) {
  g.beginPath()
  if (deco === 'stars') { for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .22 : s * .5, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) } g.closePath() }
  else if (deco === 'hearts') { g.moveTo(0, s * .42); g.bezierCurveTo(-s * .75, -s * .05, -s * .35, -s * .6, 0, -s * .2); g.bezierCurveTo(s * .35, -s * .6, s * .75, -s * .05, 0, s * .42) }
  else if (deco === 'petals') { g.moveTo(0, s * .5); g.bezierCurveTo(-s * .55, s * .1, -s * .35, -s * .5, 0, -s * .3); g.bezierCurveTo(s * .35, -s * .5, s * .55, s * .1, 0, s * .5) }
  else if (deco === 'bubbles') g.arc(0, 0, s * .38, 0, Math.PI * 2)
  else g.rect(-s * .3, -s * .3, s * .6, s * .6)
  g.fill()
}
/** a burst from the middle as the thanks come in, the same every time it is drawn */
function burst(g: G, look: Look, cx: number, cy: number, w: number, h: number, size: number, ms: number) {
  const k = ms / 1400
  if (look.deco === 'none' || k <= 0 || k >= 1) return
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399 + .4, far = .55 + (i * 37 % 10) / 20, go = ease(k)
    g.save(); g.globalAlpha *= (1 - k) * .9; g.fillStyle = i % 3 ? look.accent : look.line
    g.translate(cx + Math.cos(a) * w * .5 * far * go, cy + Math.sin(a) * h * .5 * far * go + k * k * size); g.rotate(a + k * 2.4); piece(g, look.deco, size * (.55 + (i % 4) * .14)); g.restore()
  }
}

type Draw = { g: G; it: WidgetItem; now: number; base: string }

function chat({ g, it, now, base }: Draw, lines: readonly ChatLine[]) {
  if (it.type !== 'chat') return
  const { look, size } = it, pad = look.shape === 'none' ? 0 : size * .5, gap = size * .3, lh = size * 1.32
  let y = it.h
  for (const line of lines.slice(-it.rows).reverse()) {
    const age = now - line.at, left = it.stay ? it.stay * 1000 - age : Infinity, here = ease(age / IN), alpha = Math.min(1, Math.max(0, left / OUT)) * here
    if (alpha <= 0) continue
    g.font = fontOf(look, size, 700, base)
    const name = short(g, line.user, it.w * .5), gapW = size * .45, nameW = g.measureText(name).width + gapW
    g.font = fontOf(look, size, 500, base)
    // the words start after the name and go on under it
    const room = it.w - pad * 2, width = (s: string) => g.measureText(s).width
    const [first = '', ...rest] = wrap(width, line.text, Math.max(size, room - nameW), 99)
    const under = rest.length ? wrap(width, line.text.slice(line.text.indexOf(first) + first.length).trim(), room, 3) : []
    const boxW = Math.min(it.w, pad * 2 + Math.max(nameW + width(first), ...under.map(width))), boxH = lh * (1 + under.length) + pad * .7
    y -= boxH * here
    // a line the box has no room for whole isn't begun
    if (y < -1) break
    g.save(); g.globalAlpha *= alpha; g.translate((1 - here) * -size, y)
    plate(g, under.length && look.shape === 'pill' ? { ...look, shape: 'box', radius: size } : look, 0, 0, boxW, boxH)
    g.textAlign = 'left'; g.textBaseline = 'middle'
    const mid = pad * .35 + lh / 2
    g.font = fontOf(look, size, 700, base); put(g, look, name, pad, mid, look.accent, size)
    g.font = fontOf(look, size, 500, base); put(g, look, first, pad + nameW, mid, look.ink, size)
    under.forEach((l, i) => put(g, look, l, pad, mid + lh * (i + 1), look.ink, size))
    g.restore()
    y -= gap * here
  }
}

function alert({ g, it, now, base }: Draw, a: Thanks) {
  if (it.type !== 'alert') return
  const { look, size } = it, age = now - a.at, left = a.until - now
  if (age < 0 || left <= 0) return
  const here = Math.min(ease(age / IN), ease(left / OUT)), pad = size * .8, room = it.w - pad * 2, width = (s: string) => g.measureText(s).width
  const rows: { text: string; size: number; weight: number; colour: string }[] = []
  const add = (text: string, k: number, weight: number, colour: string, most: number) => { const s = size * k; g.font = fontOf(look, s, weight, base); for (const t of wrap(width, text, room, most)) rows.push({ text: t, size: s, weight, colour }) }
  add(it.words.replaceAll('{name}', a.user) || a.user, 1.3, 700, look.ink, 2)
  add(a.gift, 1.6, 800, look.accent, 1)
  if (a.note) add(a.note, 1, 500, look.ink, 2)
  const H = rows.reduce((h, r) => h + r.size * 1.36, 0) + pad, W = Math.min(it.w, Math.max(...rows.map((r) => { g.font = fontOf(look, r.size, r.weight, base); return width(r.text) })) + pad * 2)
  // more than its box has room for: smaller, all of it
  const k = Math.min(1, it.h / H) * (.86 + .14 * here)
  g.save(); g.globalAlpha *= here; g.translate(it.w / 2, it.h / 2); g.scale(k, k)
  burst(g, look, 0, 0, it.w * 1.1, it.h * 1.3, size, age)
  plate(g, look.shape === 'pill' ? { ...look, shape: 'box', radius: Math.max(look.radius, size) } : look, -W / 2, -H / 2, W, H)
  g.textAlign = 'center'; g.textBaseline = 'middle'
  let y = -H / 2 + pad / 2
  for (const r of rows) { g.font = fontOf(look, r.size, r.weight, base); put(g, look, r.text, 0, y + r.size * .68, r.colour, r.size); y += r.size * 1.36 }
  g.restore()
}

function goal({ g, it, base }: Draw, have: number) {
  if (it.type !== 'goal') return
  const { look } = it, size = Math.min(it.size, it.h * .36), pad = look.shape === 'none' ? 0 : size * .7, share = Math.min(1, have / it.target)
  plate(g, look.shape === 'pill' ? { ...look, shape: 'box', radius: Math.max(look.radius, size) } : look, 0, 0, it.w, it.h)
  const top = it.h / 2 - size * .45, bar = Math.max(6, size * .5), by = it.h / 2 + size * .42
  g.textBaseline = 'middle'; g.font = fontOf(look, size, 700, base)
  const count = `${have.toLocaleString('en-US')} / ${it.target.toLocaleString('en-US')}`, countW = g.measureText(count).width
  g.textAlign = 'right'; put(g, look, count, it.w - pad, top, look.accent, size)
  g.textAlign = 'left'; put(g, look, short(g, it.title, it.w - pad * 2 - countW - size * .6), pad, top, look.ink, size)
  const w = it.w - pad * 2
  g.beginPath(); g.roundRect(pad, by, w, bar, bar / 2); g.fillStyle = look.shape === 'none' ? rgba('#000000', .45) : rgba(look.ink, .16); g.fill()
  if (share > 0) { g.save(); g.clip(); g.beginPath(); g.roundRect(pad, by, Math.max(bar, w * share), bar, bar / 2); g.fillStyle = look.accent; g.fill(); g.restore() }
}

function countdown({ g, it, now, base }: Draw, live: Live) {
  if (it.type !== 'countdown') return
  const { look } = it, left = leftOf(live.timers[it.key], it.secs, now), over = left <= 0 && it.done
  plate(g, look.shape === 'pill' ? { ...look, shape: 'box', radius: Math.max(look.radius, it.size) } : look, 0, 0, it.w, it.h)
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const room = it.w * .9, title = over ? '' : it.title, small = Math.min(it.size, it.h * .24)
  const text = over ? it.done : clock(left)
  let big = it.h * (title ? .46 : .6)
  g.font = fontOf(look, big, 800, base)
  big = Math.max(12, big * Math.min(1, room / g.measureText(over ? text : text.replace(/\d/g, '0')).width))
  if (title) { g.font = fontOf(look, small, 600, base); put(g, look, short(g, title, room), it.w / 2, it.h * .26, look.ink, small) }
  g.font = fontOf(look, big, 800, base); put(g, look, text, it.w / 2, it.h * (title ? .63 : .52), look.accent, big)
}

export type Samples = { chat: { user: string; text: string }[]; gift: { user: string; gift: string; note: string } }
/** draws it with its own corner at 0, 0. samples: while editing, what an empty one shows, faintly, to be placed by */
export function paintWidget(g: G, it: WidgetItem, live: Live, now: number, base: string, samples?: Samples) {
  const d: Draw = { g, it, now, base }
  g.save()
  if (it.type === 'chat') {
    if (live.chat.length || !samples) chat(d, live.chat)
    else { g.globalAlpha *= .6; chat(d, samples.chat.map((c, i) => ({ ...c, id: String(i), at: now - IN }))) }
  } else if (it.type === 'alert') {
    if (live.alert || !samples) { if (live.alert) alert(d, live.alert) }
    else { g.globalAlpha *= .6; alert(d, { ...samples.gift, id: '', at: now - 5000, until: now + 5000 }) }
  } else if (it.type === 'goal') goal(d, live.goals[it.key] ?? 0)
  else countdown(d, live)
  g.restore()
}
/** how long what it shows stays as it is (ms): 0 while something moves */
export function stillFor(it: WidgetItem, live: Live, now: number): number {
  if (it.type === 'countdown') {
    const timer = live.timers[it.key]
    return running(timer, now) ? ((timer!.ends! - now) % 1000) || 1000 : Infinity
  }
  if (it.type === 'alert') {
    const a = live.alert
    if (!a || now >= a.until) return Infinity
    return now - a.at < 1400 || a.until - now <= OUT ? 0 : a.until - now - OUT
  }
  if (it.type !== 'chat') return Infinity
  let least = Infinity
  for (const line of live.chat.slice(-it.rows)) {
    const age = now - line.at, left = it.stay ? it.stay * 1000 - age : Infinity
    if (left <= 0) continue
    if (age < IN || left <= OUT) return 0
    least = Math.min(least, left - OUT)
  }
  return least
}
