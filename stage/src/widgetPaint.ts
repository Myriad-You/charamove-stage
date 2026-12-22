// The 直播素材 drawn on a 2D canvas (widgets.ts), from what they show (widgetFeed.ts) and the clock alone: the editor, the
// output window (WidgetView.tsx) and a video (render.ts) draw the same picture for the same moment.
import { getLocale } from './i18n'
import { leftOf, running, type ChatLine, type Live, type Thanks } from './widgetFeed'
import { clock, type GiftPic, type Look, type WidgetItem } from './widgets'

type G = CanvasRenderingContext2D
const IN = 260, OUT = 320  // ms: coming in, going out
const FAMILY: Record<Look['font'], string> = {
  sans: '', round: '"Hiragino Maru Gothic ProN","Yuanti SC","YouYuan","Arial Rounded MT Bold",', serif: '"Songti SC","SimSun","Hiragino Mincho ProN","Noto Serif CJK SC",Georgia,', hand: '"Kaiti SC","KaiTi","Klee One","Comic Sans MS",',
}
// Hiragino Maru has Japanese forms only: in Simplified Chinese 鱼, 过, 爱 fall through to another font, of another
// weight, in the middle of a line. There the rounded Chinese fonts come first and it isn't asked for at all
const ROUND_HANS = '"Yuanti SC","YouYuan","Arial Rounded MT Bold",'
/** the fonts of a kind, before the app's own (a text on the stage can be rounded too: paint.ts, Stage.tsx) */
export const familyOf = (font: Look['font']) => font === 'round' && getLocale() === 'zh-Hans' ? ROUND_HANS : FAMILY[font]
export const fontOf = (look: Look, size: number, weight: number, base: string) => `${weight} ${size}px ${familyOf(look.font)}${base}`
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
function plate(g: G, look: Look, x: number, y: number, w: number, h: number, size: number, k = frameScale(size, w, h)) {
  if (look.shape === 'none') return
  if (framed(look, w, h, k)) { scallop(g, look, x, y, w, h, k, look.bg); return }
  const edge = 2, r = Math.min(look.shape === 'pill' ? 999 : look.radius, w / 2, h / 2)
  g.beginPath(); g.roundRect(x + edge / 2, y + edge / 2, w - edge, h - edge, r)
  g.fillStyle = rgba(look.bg, look.alpha); g.fill()
  g.lineWidth = edge; g.strokeStyle = look.line; g.stroke()
}

// ---------------------------------------------------------------- the scalloped frame (look.frame 'scallop')

const scalloped = (look: Look) => look.frame === 'scallop' && look.shape !== 'none'
/** its measures at 1 (words of size 30): each scallop's width, the band of paper to the inner box, the two lines */
const LOBE = 46, BAND = 26, CORNER = 26, OUTER = 2.6, INNER = 2
/** how big a frame is drawn: by the size of the words, and smaller on a box too low for a band on both sides */
export const frameScale = (size: number, w: number, h: number) => Math.max(.3, Math.min(size / 30, Math.min(w, h) / 170))
/** how far in from the box's edge its inner box is */
export const frameInset = (k: number) => BAND * k + reach(k)
/** a scallop rises .2534 of its width above the line it stands on (radius .62 of the width), and that line is 8 in from
 *  the outline's own box (edgePath): the frame is drawn the rest of the way in, so none is cut off at the box's edge */
const reach = (k: number) => Math.max(0, .2534 * LOBE * 1.25 - 8) * k + OUTER * k / 2
/** whether a box this size gets the scalloped edge: one with no room for a scallop between its corners is a plain
 *  rounded box, as in any other look */
const framed = (look: Look, w: number, h: number, k: number) => scalloped(look) && Math.min(w, h) - 2 * reach(k) - 2 * CORNER * k >= LOBE * k
/** how many scallops along an edge and how wide each: as many as fit at about `lobe` each, at least two, so a longer
 *  edge has more of them and none is stretched */
export function scallops(length: number, lobe: number) { const n = Math.max(2, Math.round(length / lobe)); return { n, each: length / n } }

/** an arc from where the pen is to (x, y), clockwise, of radius r: a scallop bulging to the left of the way it goes */
export function bulge(g: CanvasPath, from: [number, number], x: number, y: number, r: number) {
  const [x0, y0] = from, dx = x - x0, dy = y - y0, c = Math.hypot(dx, dy), d = Math.sqrt(Math.max(0, r * r - c * c / 4))
  const cx = (x0 + x) / 2 - dy / c * d, cy = (y0 + y) / 2 + dx / c * d
  g.arc(cx, cy, r, Math.atan2(y0 - cy, x0 - cx), Math.atan2(y - cy, x - cx), false)
  from[0] = x; from[1] = y
}
/** the outline: scallops of about the same size on every edge, one bigger one on each corner, all four corners alike */
function edgePath(g: G, x: number, y: number, w: number, h: number, k: number) {
  const e = 8 * k, r = CORNER * k, top = scallops(w - 2 * r, LOBE * k), side = scallops(h - 2 * r, LOBE * k), round = r * Math.SQRT2 * .62, at: [number, number] = [x + r, y + e]
  g.moveTo(...at)
  for (let i = 1; i <= top.n; i++) bulge(g, at, x + r + top.each * i, y + e, top.each * .62)
  bulge(g, at, x + w - e, y + r, round)
  for (let i = 1; i <= side.n; i++) bulge(g, at, x + w - e, y + r + side.each * i, side.each * .62)
  bulge(g, at, x + w - r, y + h - e, round)
  for (let i = 1; i <= top.n; i++) bulge(g, at, x + w - r - top.each * i, y + h - e, top.each * .62)
  bulge(g, at, x + e, y + h - r, round)
  for (let i = 1; i <= side.n; i++) bulge(g, at, x + e, y + h - r - side.each * i, side.each * .62)
  bulge(g, at, x + r, y + e, round)
  g.closePath()
}
/** the rounded box inside the frame in the box x, y, w, h, and its corners' radius */
export function scallopInner(x: number, y: number, w: number, h: number, k: number) {
  const m = frameInset(k)
  return { x: x + m, y: y + m, w: w - 2 * m, h: h - 2 * m, r: Math.max(0, Math.min(22 * k, (h - 2 * m) / 2)), line: INNER * k }
}
/** the frame in the box x, y, w, h: the scalloped paper, and inside it a rounded box filled with `fill` */
export function scallop(g: G, look: Look, x: number, y: number, w: number, h: number, k: number, fill: string) {
  const out = reach(k), inner = scallopInner(x, y, w, h, k)
  g.save(); g.lineJoin = 'round'
  g.beginPath(); edgePath(g, x + out, y + out, w - 2 * out, h - 2 * out, k)
  g.fillStyle = rgba(look.paper, look.alpha); g.fill(); g.lineWidth = OUTER * k; g.strokeStyle = look.line; g.stroke()
  g.beginPath(); g.roundRect(inner.x, inner.y, inner.w, inner.h, inner.r)
  g.fillStyle = rgba(fill, look.alpha); g.fill(); g.lineWidth = inner.line; g.stroke()
  g.restore()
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

/** the lines from the bottom up. In a scalloped frame: the frame over the whole box, the lines inside it on plain
 *  rounded patches of their background, with no edge of their own. faint: how strongly the lines show */
function chat({ g, it: whole, now, base }: Draw, lines: readonly ChatLine[], faint = 1) {
  if (whole.type !== 'chat') return
  let it = whole
  const k = frameScale(whole.size, whole.w, whole.h)
  if (framed(whole.look, whole.w, whole.h, k)) {
    const m = frameInset(k) + whole.size * .35
    scallop(g, whole.look, 0, 0, whole.w, whole.h, k, whole.look.panel)
    g.translate(m, m); it = { ...whole, w: whole.w - 2 * m, h: whole.h - 2 * m }
  }
  g.globalAlpha *= faint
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
    if (scalloped(look)) { g.beginPath(); g.roundRect(0, 0, boxW, boxH, Math.min(size * .8, boxH / 2)); g.fillStyle = rgba(look.bg, look.alpha); g.fill() }
    else plate(g, under.length && look.shape === 'pill' ? { ...look, shape: 'box', radius: size } : look, 0, 0, boxW, boxH, size)
    g.textAlign = 'left'; g.textBaseline = 'middle'
    const mid = pad * .35 + lh / 2
    g.font = fontOf(look, size, 700, base); put(g, look, name, pad, mid, look.accent, size)
    g.font = fontOf(look, size, 500, base); put(g, look, first, pad + nameW, mid, look.ink, size)
    under.forEach((l, i) => put(g, look, l, pad, mid + lh * (i + 1), look.ink, size))
    g.restore()
    y -= gap * here
  }
}

// ---------------------------------------------------------------- thanks, and a picture of what was given

/** a gift's picture, or undefined while it isn't loaded (giftPictures.ts, or a video's own) */
export type GiftPictures = (pic: GiftPic) => HTMLImageElement | undefined
/** ms the picture springs and sways after coming in; still from then on, and nothing is drawn again */
const SWAY = 1500
/** the space kept for it: it springs a little bigger, and leans, without leaving the widget's box */
const ROOM = 1.1, cell = ({ w, h }: { w: number; h: number }) => ({ w: Math.max(w * ROOM, w + h * .09), h: h * ROOM })
/** how big each Tier's is: beside the words, by the height of their box; above them, by the size of the words */
const BESIDE = [.62, 1.15, .86], ABOVE = [3, 4.8, 3.9]
/** a picture of about `size` each way whatever its shape (a wide one as big to the eye as a high one), within h and w */
const sized = (aspect: number, size: number, h: number, w: number) => { const k = Math.min(size, h * Math.sqrt(aspect), w / Math.sqrt(aspect)); return { w: k * Math.sqrt(aspect), h: k / Math.sqrt(aspect) } }

/** where the picture goes in this widget: on the middle of the box's upper edge, or, in one too low for both, at the left
 *  of the words. By the widget alone (two lines, a big gift), so every gift is in the same place */
function giftAbove(it: WidgetItem, edge: number, over: number) {
  const { size } = it, h = size * (2.9 * 1.36 + .8) + edge, w = size * 10 + edge, tall = h + size * ABOVE[1] * ROOM - over
  return Math.min(1, it.h / tall, it.w / w) >= .9 * Math.min(1, it.h / h, it.w / (w + h - over))
}
/** the picture as it comes in: from nothing to a little too big and back, then leaning from side to side, less and less */
export function giftMotion(age: number) {
  const t = Math.min(1, Math.max(0, (age - 60) / 420)) - 1, left = Math.max(0, 1 - age / SWAY)
  return { scale: Math.max(0, 1 + 2.4 * t ** 3 + 1.4 * t ** 2), lean: age > 480 && left > 0 ? Math.sin((age - 480) / 105) * left * .075 : 0 }
}

function alert({ g, it, now, base }: Draw, a: Thanks, pictures?: GiftPictures) {
  if (it.type !== 'alert') return
  const { look, size } = it, age = now - a.at, left = a.until - now
  if (age < 0 || left <= 0) return
  const here = Math.min(ease(age / IN), ease(left / OUT)), pad = size * .8, width = (s: string) => g.measureText(s).width
  // a scalloped edge goes round the words, not over them
  const k0 = frameScale(size, it.w, it.h), edge = scalloped(look) ? frameInset(k0) * 2 : 0
  // the picture lies over the box's edge, as far in as the words are not; bare words have no edge to lie over
  const tier = a.tier ?? 0, pic = it.art?.[tier], image = pic ? pictures?.(pic) : undefined, aspect = image ? image.width / image.height : 1
  const over = look.shape === 'none' ? 0 : edge / 2 + pad * .4, above = !!image && giftAbove(it, edge, over)
  // beside the words, it takes some of their room (as high as two lines make the box)
  const two = size * (2.9 * 1.36 + .8) + edge, takes = !image ? 0 : edge + (above ? 0 : cell(sized(aspect, two * BESIDE[tier], two * 1.15, two * 1.2)).w - over)
  const room = !image ? it.w - pad * 2 : Math.max(it.w * .4, it.w / Math.min(1, it.h / two) - pad * 2 - takes)
  const rows: { text: string; size: number; weight: number; colour: string }[] = []
  const add = (text: string, k: number, weight: number, colour: string, most: number) => { const s = size * k; g.font = fontOf(look, s, weight, base); for (const t of wrap(width, text, room, most)) rows.push({ text: t, size: s, weight, colour }) }
  add(it.words.replaceAll('{name}', a.user) || a.user, 1.3, 700, look.ink, 2)
  add(a.gift, 1.6, 800, look.accent, 1)
  if (a.note) add(a.note, 1, 500, look.ink, 2)
  const H = rows.reduce((h, r) => h + r.size * 1.36, 0) + pad + edge, W = Math.min(image ? Infinity : it.w, Math.max(...rows.map((r) => { g.font = fontOf(look, r.size, r.weight, base); return width(r.text) })) + pad * 2 + edge)
  // more than its box has room for: smaller, all of it
  const fits = Math.min(1, it.h / H), p = !image ? { w: 0, h: 0 } : above ? sized(aspect, size * ABOVE[tier], size * ABOVE[1], W * .9) : sized(aspect, H * BESIDE[tier], Math.min(H * 1.15, it.h / fits / ROOM), H * 1.2)
  // all of it, the words' box and the picture, in the middle; x, y: the middle of the box
  const c = cell(p), allW = above ? Math.max(W, c.w) : image ? W + c.w - over : W, allH = above ? H + c.h - over : Math.max(H, c.h)
  const x = above ? 0 : (allW - W) / 2, y0 = above ? (allH - H) / 2 : 0
  const k = (image ? Math.min(1, it.h / allH, it.w / allW) : fits) * (.86 + .14 * here)
  g.save(); g.globalAlpha *= here; g.translate(it.w / 2, it.h / 2); g.scale(k, k)
  burst(g, look, 0, 0, it.w * 1.1, it.h * 1.3, size, age)
  plate(g, look.shape === 'pill' ? { ...look, shape: 'box', radius: Math.max(look.radius, size) } : look, x - W / 2, y0 - H / 2, W, H, size, k0)
  if (image) {
    // it stands on its foot and leans from there: more of the space kept is above it, where it springs to
    const { scale, lean } = giftMotion(age)
    g.save(); g.translate(above ? 0 : (c.w - allW) / 2, above ? y0 - H / 2 + over : c.h / 2 - p.h * .03); g.rotate(lean); g.scale(scale, scale)
    g.imageSmoothingQuality = 'high'; g.drawImage(image, -p.w / 2, -p.h, p.w, p.h); g.restore()
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'
  let y = y0 - H / 2 + pad / 2 + edge / 2
  for (const r of rows) { g.font = fontOf(look, r.size, r.weight, base); put(g, look, r.text, x, y + r.size * .68, r.colour, r.size); y += r.size * 1.36 }
  g.restore()
}

/** what a plate holds goes inside its scalloped edge: the box made that much smaller, and the pen moved in */
function inside<T extends WidgetItem>(g: G, it: T): T {
  plate(g, it.look.shape === 'pill' ? { ...it.look, shape: 'box', radius: Math.max(it.look.radius, it.size) } : it.look, 0, 0, it.w, it.h, it.size)
  const k = frameScale(it.size, it.w, it.h), m = frameInset(k)
  if (!framed(it.look, it.w, it.h, k)) return it
  g.translate(m, m)
  return { ...it, w: Math.max(1, it.w - 2 * m), h: Math.max(1, it.h - 2 * m) }
}

function goal({ g, it: whole, base }: Draw, have: number) {
  if (whole.type !== 'goal') return
  const it = inside(g, whole), { look } = it, size = Math.min(it.size, it.h * .36), pad = look.shape === 'none' ? 0 : it !== whole ? size * .3 : size * .7, share = Math.min(1, have / it.target)
  const top = it.h / 2 - size * .45, bar = Math.max(6, size * .5), by = it.h / 2 + size * .42
  g.textBaseline = 'middle'; g.font = fontOf(look, size, 700, base)
  const count = `${have.toLocaleString('en-US')} / ${it.target.toLocaleString('en-US')}`, countW = g.measureText(count).width
  g.textAlign = 'right'; put(g, look, count, it.w - pad, top, look.accent, size)
  g.textAlign = 'left'; put(g, look, short(g, it.title, it.w - pad * 2 - countW - size * .6), pad, top, look.ink, size)
  const w = it.w - pad * 2
  g.beginPath(); g.roundRect(pad, by, w, bar, bar / 2); g.fillStyle = look.shape === 'none' ? rgba('#000000', .45) : rgba(look.ink, .16); g.fill()
  if (share > 0) { g.save(); g.clip(); g.beginPath(); g.roundRect(pad, by, Math.max(bar, w * share), bar, bar / 2); g.fillStyle = look.accent; g.fill(); g.restore() }
}

function countdown({ g, it: whole, now, base }: Draw, live: Live) {
  if (whole.type !== 'countdown') return
  const it = inside(g, whole), { look } = it, left = leftOf(live.timers[it.key], it.secs, now), over = left <= 0 && it.done
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const room = it.w * .9, title = over ? '' : it.title, small = Math.min(it.size, it.h * .24)
  const text = over ? it.done : clock(left)
  // with no title the clock has the frame to itself
  let big = it.h * (title ? .46 : it !== whole ? .82 : .6)
  g.font = fontOf(look, big, 800, base)
  big = Math.max(12, big * Math.min(1, room / g.measureText(over ? text : text.replace(/\d/g, '0')).width))
  if (title) { g.font = fontOf(look, small, 600, base); put(g, look, short(g, title, room), it.w / 2, it.h * .26, look.ink, small) }
  g.font = fontOf(look, big, 800, base); put(g, look, text, it.w / 2, it.h * (title ? .63 : .52), look.accent, big)
}

export type Samples = { chat: { user: string; text: string }[]; gift: { user: string; gift: string; note: string } }
/** draws it with its own corner at 0, 0. samples: while editing, what an empty one shows, faintly, to be placed by.
 *  pictures: where a gift's picture is had from */
export function paintWidget(g: G, it: WidgetItem, live: Live, now: number, base: string, samples?: Samples, pictures?: GiftPictures) {
  const d: Draw = { g, it, now, base }
  g.save()
  if (it.type === 'chat') {
    if (live.chat.length || !samples) chat(d, live.chat)
    else chat(d, samples.chat.map((c, i) => ({ ...c, id: String(i), at: now - IN })), .6)
  } else if (it.type === 'alert') {
    if (live.alert || !samples) { if (live.alert) alert(d, live.alert, pictures) }
    else { g.globalAlpha *= .6; alert(d, { ...samples.gift, id: '', tier: 0, at: now - 5000, until: now + 5000 }, pictures) }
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
    return now - a.at < (it.art?.[a.tier] ? SWAY : 1400) || a.until - now <= OUT ? 0 : a.until - now - OUT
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
