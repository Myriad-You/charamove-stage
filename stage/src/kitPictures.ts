// The pictures of 一句话生成整套 that aren't drawn by the image model as they are used: the sheet of stickers cut into
// its pieces, and the desks in front of the cast and the game scene's wall, frame and bar drawn here. A half-length character ends
// in a straight cut at the bottom and the sleeves; the desk hides it. Flat colour comes out of the model with a clean
// transparent ground, so a sticker is what hangs together on it; the model leaves some insides half see-through, which
// are made solid again (a faint shadow stays faint).
import type { Hole } from './hole'
import { tr } from './i18n'
import { bulge, frameInset, frameScale, scallop, scallopInner } from './widgetPaint'
import { kitLook, mix, type Palette } from './kitTheme'

export type Piece = { x: number; y: number; w: number; h: number; data: Uint8ClampedArray }
type Part = { n: number; x0: number; y0: number; x1: number; y1: number; labels: number[] }

/** the things on a sheet (RGBA, w × h), at most `most`, in reading order: what hangs together where alpha is `empty`
 *  or more, parts close to each other taken as one (a star and its cord), specks under `least` pixels left out. Each
 *  is to be in a place of its own on `grid`, so with more than `most` those in one place are one, and the rows are the
 *  grid's (a small thing high in its place is still in its row). It comes cut to itself with a little margin, only its
 *  own pixels in it, its inside solid from alpha `full` on */
export function pieces(data: ArrayLike<number>, w: number, h: number, { empty = 24, full = 100, most = 6, least = Math.max(48, w * h * .0008), gap = Math.round(Math.min(w, h) * .015), grid = undefined as readonly [cols: number, rows: number] | undefined } = {}): Piece[] {
  const label = new Int32Array(w * h), parts: Part[] = [], stack: number[] = []
  const solid = (i: number) => data[i * 4 + 3] >= empty
  for (let start = 0; start < w * h; start++) {
    if (label[start] || !solid(start)) continue
    const id = parts.length + 1, part: Part = { n: 0, x0: w, y0: h, x1: -1, y1: -1, labels: [id] }
    label[start] = id; stack.push(start)
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w
      part.n++; if (x < part.x0) part.x0 = x; if (x > part.x1) part.x1 = x; if (y < part.y0) part.y0 = y; if (y > part.y1) part.y1 = y
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !label[j] && solid(j)) { label[j] = id; stack.push(j) }
      }
    }
    parts.push(part)
  }
  // near ones as one, until none are near
  let groups = parts.filter((p) => p.n >= least)
  for (let merged = true; merged;) {
    merged = false
    for (let a = 0; a < groups.length && !merged; a++) for (let b = a + 1; b < groups.length && !merged; b++) {
      const p = groups[a], q = groups[b]
      if (p.x0 - gap > q.x1 || q.x0 - gap > p.x1 || p.y0 - gap > q.y1 || q.y0 - gap > p.y1) continue
      groups[a] = { n: p.n + q.n, x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1), labels: [...p.labels, ...q.labels] }
      groups.splice(b, 1); merged = true
    }
  }
  // more than there were to be, each in a place of its own: one came apart, so what is in one place is one
  if (grid && groups.length > most) {
    const cells = new Map<number, Part>()
    for (const p of groups) {
      const at = Math.floor((p.x0 + p.x1) / 2 / w * grid[0]) + grid[0] * Math.floor((p.y0 + p.y1) / 2 / h * grid[1]), q = cells.get(at)
      cells.set(at, q ? { n: p.n + q.n, x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1), labels: [...p.labels, ...q.labels] } : p)
    }
    groups = [...cells.values()]
  }
  groups = groups.sort((p, q) => q.n - p.n).slice(0, most)
  // rows first: a piece whose middle is below the row's lowest top starts another
  const mid = (p: Part) => (p.y0 + p.y1) / 2
  groups.sort((p, q) => mid(p) - mid(q))
  let rows: Part[][] = grid ? Array.from({ length: grid[1] }, (_, r) => groups.filter((p) => Math.floor(mid(p) / h * grid[1]) === r)) : []
  if (!grid || rows.some((row) => row.length !== grid[0])) rows = []
  if (!rows.length) for (const p of groups) { const row = rows.at(-1); if (row && mid(p) < Math.max(...row.map((r) => r.y1))) row.push(p); else rows.push([p]) }
  return rows.flatMap((row) => row.sort((p, q) => p.x0 - q.x0)).map((p) => {
    const own = new Set(p.labels), m = 2, x0 = Math.max(0, p.x0 - m), y0 = Math.max(0, p.y0 - m), pw = Math.min(w, p.x1 + m + 1) - x0, ph = Math.min(h, p.y1 + m + 1) - y0
    const out = new Uint8ClampedArray(pw * ph * 4), mine = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && own.has(label[y * w + x])
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const sx = x0 + x, sy = y0 + y
      if (!mine(sx, sy)) continue
      const from = (sy * w + sx) * 4, to = (y * pw + x) * 4
      out[to] = data[from]; out[to + 1] = data[from + 1]; out[to + 2] = data[from + 2]
      let inside = data[from + 3] >= full
      for (let dy = -1; dy <= 1 && inside; dy++) for (let dx = -1; dx <= 1; dx++) if (!mine(sx + dx, sy + dy)) { inside = false; break }
      out[to + 3] = inside ? 255 : data[from + 3]
    }
    return { x: x0, y: y0, w: pw, h: ph, data: out }
  })
}

const png = (c: HTMLCanvasElement, name: string) => new Promise<File>((done, fail) => c.toBlob((b) => b ? done(new File([b], name, { type: 'image/png' })) : fail(new Error('canvas')), 'image/png'))

/** whether what was cut from a sheet is stickers: not when nothing is, when nothing of the sheet is see-through (the
 *  model painted a background), or when one of several takes up most of it (they run into each other) */
export function areStickers(found: readonly Piece[], data: ArrayLike<number>, w: number, h: number, asked: number) {
  if (!found.length || (asked > 1 && found.some((p) => p.w * p.h > w * h / 2))) return false
  for (let i = 3; i < w * h * 4; i += 4) if (data[i] < 24) return true
  return false
}

/** a sheet can come with a faint haze round everything, which joins one thing to the next and shows as a pale rim: what
 *  is thinner than this is none of them, and the rest is thinned as much (cleared). Hazy: more of it than the soft edges
 *  of things are */
const HAZE = 64, FIRM = 210
export function cleared(data: Uint8ClampedArray) { for (let i = 3; i < data.length; i += 4) data[i] = (data[i] - HAZE) / (FIRM - HAZE) * 255 }
export function isHazy(data: ArrayLike<number>) {
  let n = 0
  for (let i = 3; i < data.length; i += 4) if (data[i] >= 24 && data[i] < HAZE) n++
  return n > data.length / 4 * .02
}
/** what is on a sheet. All but stickers have each its place (kitPrompt.ts), so it is all of them or an error, what hangs
 *  loosely (a ribbon, a tag) or came apart taken with its own, and two that are close kept two. The room's things are
 *  behind someone: `back`, a colour they are brought this much nearer to, whatever the model made of "quiet" */
export type SheetOf = 'stickers' | 'gifts' | 'things'
export const BACK = .22
/** the sheet as files, one a thing; asked: how many it was to have. One that isn't separate things is an error */
export async function cutSheet(file: Blob, asked: number, of: SheetOf = 'stickers', back?: string, rows = 1): Promise<File[]> {
  const whole = of !== 'stickers'
  const image = await createImageBitmap(file), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
  try {
    c.width = image.width; c.height = image.height; g.drawImage(image, 0, 0)
    const { data } = g.getImageData(0, 0, c.width, c.height), files: File[] = []
    const cut = (gap: number) => pieces(data, c.width, c.height, whole ? { most: asked, grid: [asked / rows, rows], gap: Math.round(Math.min(c.width, c.height) * gap) } : {})
    const apart = () => { const all = cut(.03); return whole && all.length < asked ? cut(.01) : all }
    const hazy = whole && isHazy(data)
    if (hazy) cleared(data)
    let found = apart()
    if (whole && !hazy && found.length < asked) { cleared(data); found = apart() }
    if (!areStickers(found, data, c.width, c.height, asked) || (whole && found.length < asked)) throw new Error(of === 'gifts' ? tr('图里没有分开的三件礼物') : whole ? tr('图里没有分开的 {0} 件东西', asked) : tr('图里没有分开的透明底贴纸'))
    for (const [i, p] of found.entries()) {
      const one = document.createElement('canvas'); one.width = p.w; one.height = p.h
      const o = one.getContext('2d')!
      o.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0)
      if (back) { o.globalCompositeOperation = 'source-atop'; o.globalAlpha = BACK; o.fillStyle = back; o.fillRect(0, 0, p.w, p.h) }
      files.push(await png(one, `${of.slice(0, -1)}-${i + 1}.png`))
    }
    return files
  } finally { image.close() }
}

/** where a desk stands, in shares of the stage: its middle across, its width, its top */
export type DeskAt = { mid: number; width: number; top: number }
/** the chat's: across the middle at the bottom, about 0.4 of the width, its top at 0.86 */
export const CHAT_DESK: DeskAt = { mid: .5, width: .4, top: .86 }
/** the game scene's: a small one in the right column, under the chat, the cast behind it */
export const GAME_DESK: DeskAt = { mid: .885, width: .21, top: .925 }
/** the same two on an upright stage: the chat's nearly from edge to edge, the game's under the right half; both higher,
 *  for a phone's app lays its own chat over the bottom of the picture */
export const UPRIGHT_DESK: DeskAt = { mid: .5, width: .97, top: .72 }, UPRIGHT_GAME_DESK: DeskAt = { mid: .76, width: .44, top: .78 }
export const chatDesk = (W: number, H: number) => H > W ? UPRIGHT_DESK : CHAT_DESK
export const gameDesk = (W: number, H: number) => H > W ? UPRIGHT_GAME_DESK : GAME_DESK
/** the desk's box on a stage W × H */
export function deskBox(W: number, H: number, at = chatDesk(W, H)) {
  const k = Math.min(W, H) / 1080, top = Math.round(H * at.top), w = Math.round(W * at.width), over = Math.round(16 * k)
  return { x: Math.round(W * at.mid - w / 2) - over, y: top, w: w + 2 * over, h: H - top, k, over }
}
/** the desk as a picture its box's size: a white top, a scalloped edge under it, a cloth in a pale fill1 with its folds */
export async function deskFile(p: Palette, W: number, H: number, at = chatDesk(W, H)): Promise<File> {
  const box = deskBox(W, H, at), { k, over } = box, cloth = mix(p.fill1, p.paper, .35), c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = box.w; c.height = box.h
  const x = over, y = 2 * k, w = box.w - 2 * over, low = box.h + 10
  g.lineJoin = 'round'; g.strokeStyle = p.line
  g.beginPath(); g.rect(x + 14 * k, y + 30 * k, w - 28 * k, low); g.fillStyle = cloth; g.fill(); g.lineWidth = 2.6 * k; g.stroke()
  g.fillStyle = mix(cloth, p.line, .1)
  for (const at of [.16, .37, .62, .85]) {
    const s = at < .5 ? -1 : 1, x0 = x + w * at, y0 = y + 66 * k
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + s * 10 * k, y0 + 60 * k, x0 + s * 16 * k, low); g.lineTo(x0, low); g.closePath(); g.fill()
  }
  const n = Math.max(2, Math.round(w / (58 * k))), each = w / n, pen: [number, number] = [x + w, y + 46 * k]
  g.beginPath(); g.moveTo(x, y + 20 * k); g.lineTo(x + w, y + 20 * k); g.lineTo(...pen)
  for (let i = 1; i <= n; i++) bulge(g, pen, x + w - each * i, y + 46 * k, each * .6)
  g.closePath(); g.fillStyle = p.paper; g.fill(); g.lineWidth = 2.4 * k; g.stroke()
  g.beginPath(); g.roundRect(x - 12 * k, y, w + 24 * k, 24 * k, 12 * k); g.fill(); g.lineWidth = 2.6 * k; g.stroke()
  return png(c, 'desk.png')
}

/** the size of a set's overlay words on a stage W × H: the scallops of every frame of the set go by it. An upright stage
 *  is as wide as a phone, so they are bigger there */
export const kitSize = (W: number, H: number) => Math.max(16, Math.round(Math.min(W, H) * (H > W ? .031 : .024)))
/** where the game shows in the game scene: most of the stage on the left, 16:9, with room above it for the frame and
 *  below it for the bar; OBS shows it through the hole the frame leaves (or a chroma key, through green). On a stage less
 *  wide than 16:9 it is less high, and it and its bar stand in the middle of the height. The frame starts under the
 *  label that says the host is an AI (paint.ts aiLabelBox). Upright: across the top,
 *  nearly as wide as the stage, under where a phone's app has its own bar */
export function gameBox(W: number, H: number) {
  if (H > W) { const h = Math.round(Math.min(W * .912 * 9 / 16, H * .29)), w = Math.round(h * 16 / 9); return { x: Math.round((W - w) / 2), y: Math.round(H * .12), w, h } }
  const w = Math.round(W * .715), h = Math.round(Math.min(w * 9 / 16, H * .713))
  return { x: Math.round(W * .032), y: Math.round(Math.max(H * .104, H * .08 + (H * .713 - h) / 2)), w, h }
}
/** the bar under the game the day's line is written on */
export function gameBar(W: number, H: number) {
  const box = gameBox(W, H)
  if (H > W) return { x: Math.round(W * .03), y: Math.round(box.y + box.h + H * .043), w: Math.round(W * .94), h: Math.round(H * .058) }
  return { x: Math.round(W * .04), y: Math.round(box.y + box.h + H * .06), w: Math.round(W * .7), h: Math.round(H * .095) }
}

/** the game scene's wall, a picture the stage's size: stripes and a floor. The frame, in front of it, opens it where the
 *  game goes (hole.ts) */
export async function gameWallFile(p: Palette, W: number, H: number): Promise<File> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, k = Math.min(W, H) / 1080, bands = H > W ? 14 : 24
  c.width = W; c.height = H
  const at = (i: number) => Math.round(i * W / bands)
  g.fillStyle = p.wall; g.fillRect(0, 0, W, H)
  g.fillStyle = mix(p.wall, p.paper, .45); for (let i = 1; i < bands; i += 2) g.fillRect(at(i), 0, at(i + 1) - at(i), H)
  const floor = Math.round(H * (H > W ? .84 : .88))
  g.fillStyle = mix(p.wall, p.fill2, .55); g.fillRect(0, floor, W, H - floor)
  g.fillStyle = p.line; g.fillRect(0, floor - 1.2 * k, W, 2.4 * k)
  return png(c, 'game-wall.png')
}
/** the frame round the game: where it is on the stage (what it holds is the game's box) and its opening, its inner line
 *  kept whole */
export function gameFrame(W: number, H: number): { x: number; y: number; w: number; h: number; hole: Hole } {
  const box = gameBox(W, H), k = frameScale(kitSize(W, H), box.w, box.h), m = Math.ceil(frameInset(k)), w = box.w + 2 * m, h = box.h + 2 * m
  const inner = scallopInner(0, 0, w, h, k), e = inner.line / 2
  return { x: box.x - m, y: box.y - m, w, h, hole: { x: (inner.x + e) / w, y: (inner.y + e) / h, w: (inner.w - 2 * e) / w, h: (inner.h - 2 * e) / h, r: Math.max(0, inner.r - e) / w } }
}
/** the frame as a picture its size, truly see-through inside */
export async function gameFrameFile(p: Palette, W: number, H: number): Promise<File> {
  const { w, h, hole } = gameFrame(W, H), box = gameBox(W, H), c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = w; c.height = h
  scallop(g, kitLook(p), 0, 0, w, h, frameScale(kitSize(W, H), box.w, box.h), p.paper)
  g.globalCompositeOperation = 'destination-out'
  g.beginPath(); g.roundRect(hole.x * w, hole.y * h, hole.w * w, hole.h * h, hole.r * w); g.fill()
  return png(c, 'game-frame.png')
}
/** the bar under the game as a picture its size */
export async function gameBarFile(p: Palette, W: number, H: number): Promise<File> {
  const { w, h } = gameBar(W, H), c = document.createElement('canvas')
  c.width = w; c.height = h
  scallop(c.getContext('2d')!, kitLook(p), 0, 0, w, h, frameScale(kitSize(W, H), w, h), p.paper)
  return png(c, 'game-bar.png')
}

/** the size of the strip under a cover's title (kitCover.ts) */
export const coverStrip = (W: number, H: number) => { const h = Math.round(Math.min(W, H) * .125); return { w: Math.round(Math.min(W * .74, h * 5.6)), h } }
/** the strip as a picture its size: the game scene's bar, by itself */
export async function coverStripFile(p: Palette, W: number, H: number): Promise<File> {
  const { w, h } = coverStrip(W, H), c = document.createElement('canvas')
  c.width = w; c.height = h
  scallop(c.getContext('2d')!, kitLook(p), 0, 0, w, h, frameScale(kitSize(W, H) * 1.3, w, h), p.paper)
  return png(c, 'cover-strip.png')
}
