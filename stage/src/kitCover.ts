// 封面, the sixth scene of 一句话生成整套: the room's cover, a scene like any other, so its words, its cast and its
// stickers are moved and typed over as they are elsewhere, then saved as a picture (scenePicture.ts). It is seen the size
// of a thumbnail: a few big words, one face, a sticker or two. Nothing that platforms take a cover down for: no address,
// code, corner tag or button.
import { coverStrip } from './kitPictures'
import { coverItems, LABEL } from './kitRoom'
import { BAR, type Theme } from './kitTheme'
import type { CharacterItem, ImageItem, Item, Scene, TextItem } from './scene'

/** where a character's head is in its picture, in shares of the picture's width and height, as the player gives it: its
 *  middle, a little over the eyes, and how wide */
export type Head = { x: number; y: number; w: number }
/** a half-length one's, when it isn't known (its model is still loading) */
const HALF: Head = { x: .5, y: .215, w: .345 }
/** its part of the set's pictures and names (kitAssemble.ts) */
type Pic = { key: string; url: string; w: number; h: number }
type CoverPictures = { set: Pic; things: readonly Pic[]; stickers: readonly Pic[]; strip: Pic }
type CoverNames = { cover: string; strip: string; thing: (n: number) => string; sticker: (n: number) => string }
type Box = { x: number; y: number; w: number; h: number }

/** a character's width counted in letters' heights: a CJK one 1, another a little over half */
const wide = (t: string) => [...t].reduce((n, c) => n + (c > '\u2e7f' ? 1 : .62), 0)
/** the title in one line or two, whichever is bigger in w × h, broken between words, the first line the shorter of two
 *  as good */
export function titleLines(title: string, w: number, h: number): { text: string; size: number } {
  const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(title.replace(/\s+/g, ' ').trim())].map((s) => s.segment)
  const fit = (lines: string[]) => Math.floor(Math.min(w * .96 / Math.max(...lines.map(wide)), h / (lines.length * 1.2)))
  let best = { text: words.join(''), size: fit([words.join('')]) }
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join('').trim(), words.slice(i).join('').trim()], size = lines.every(Boolean) ? fit(lines) : 0
    // a sign isn't left to begin a line
    if (size > best.size && /^[\p{L}\p{N}]/u.test(lines[1])) best = { text: lines.join('\n'), size }
  }
  return best
}

/** the places on a cover W × H: the words on the left and the faces on the right; on one as high as it is wide or higher,
 *  the words over the faces. n: how many faces, first to last from the left; `w`: how wide each is. Of
 *  several, every second one stands a little higher, behind the others, so that hair and shoulders leave each face clear */
export function coverLayout(W: number, H: number, n: number) {
  const over = W < H * 1.2, strip = coverStrip(W, H)
  const words: Box = over ? { x: W * .06, y: H * .05, w: W * .88, h: Math.min(H * .3, W * .5) } : { x: W * .045, y: H * .17, w: W * (n ? .47 : .56), h: H * .5 }
  const bar: Box = { x: words.x + (words.w - strip.w) / 2, y: words.y + words.h + H * .02, ...strip }
  const from = over ? W * .12 : W * (n > 1 ? .52 : .55), to = over ? W * .88 : W * (n > 1 ? .99 : .97), room = (to - from) / Math.max(1, n)
  const top = over ? bar.y + bar.h : 0, face = Math.min(room * (n > 1 ? .68 : .92), over ? W * .4 : W * .2, (H - top) * .5), high = (H - top) * (over ? .36 : .34) + (n > 1 ? H * .06 : 0)
  const faces = Array.from({ length: n }, (_, i) => ({ x: from + room * (i + .5), y: top + high + (n > 1 ? (i % 2 ? -.3 : .3) * face : 0), w: face }))
  return { words, bar, faces }
}

export function coverScene(from: Scene, cast: Item[], theme: Theme, pics: CoverPictures, { names, background, uid, head }: { names: CoverNames; background: (url: string) => string; uid: () => string; head?: (id: string) => Head | null }): Scene {
  const W = from.width, H = from.height, { ink, paper, line } = theme.palette
  const shown = cast.filter((i): i is CharacterItem => i.kind === 'character' && !i.hidden), { words, bar, faces } = coverLayout(W, H, shown.length)
  const round = <T extends Box>(b: T): T => ({ ...b, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })
  // each made as big as its face is to be, and never so high up that the end of its picture shows
  const placed = new Map(shown.map((c, i) => {
    const at = (c.mirror ? ((h: Head) => ({ ...h, x: 1 - h.x })) : (h: Head) => h)(head?.(c.id) ?? HALF), k = faces[i].w / (at.w * c.w), w = c.w * k, h = c.h * k
    return [c.id, round({ x: faces[i].x - at.x * w, y: Math.max(faces[i].y - at.y * h, H * 1.01 - h), w, h })]
  }))
  const text = (box: Box, value: string, size: number, look: Pick<TextItem, 'color' | 'edge'>): TextItem => ({ id: uid(), kind: 'text', text: value, size: Math.round(size), font: 'round', bg: 'transparent', ...look, ...round(box) })
  const picture = (p: Pic, name: string, box: Box, rotation = 0): ImageItem => ({ id: uid(), kind: 'image', asset: p.key, url: p.url, name, rotation, flip: false, ...round(box) })
  // the ones that stand behind are drawn first, each with what it wears
  const behind = new Set(shown.filter((_, i) => i % 2).map((c) => c.id)), back = (i: Item) => behind.has(i.kind === 'image' && i.attachment ? i.attachment.of : i.id)
  const title = titleLines(theme.words.cover, words.w, words.h)
  return { ...from, id: uid(), name: names.cover, background: background(pics.set.url), backgroundAsset: pics.set.key, items: [
    ...coverItems(pics.things, W, H, { names, uid }),
    ...[...cast.filter(back), ...cast.filter((i) => !back(i))].map((i) => { const box = placed.get(i.id); return box ? { ...i, ...box } : i }),
    text(words, title.text, title.size, { color: paper, edge: line }),
    { ...picture(pics.strip, names.strip, bar), group: BAR }, { ...text(bar, theme.words.game, Math.min(bar.h * .4, bar.w * .84 / wide(theme.words.game)), { color: ink }), group: BAR },
    ...coverStickers(pics.stickers, W, H, shown.length, theme, { names, uid })] }
}

/** two of the stickers: one at the title's first letter, one at the end of the strip. The first two stand on the desks, so
 *  others are taken where there are some. One that would reach the label that says the host is an AI hangs under it */
export function coverStickers(pics: readonly Pic[], W: number, H: number, n: number, theme: Theme, { names, uid }: { names: Pick<CoverNames, 'sticker'>; uid: () => string }): ImageItem[] {
  const { words, bar } = coverLayout(W, H, n), size = Math.min(W, H) * .15, title = titleLines(theme.words.cover, words.w, words.h), lines = title.text.split('\n')
  // the corner of the title's first line as it is drawn: in the middle of its box
  const left = words.x + (words.w - wide(lines[0]) * title.size) / 2, top = words.y + (words.h - lines.length * 1.2 * title.size) / 2
  return (pics.length > 3 ? [2, 3] : [0, 1]).flatMap((i, place) => {
    const p = pics[i]
    if (!p) return []
    const k = Math.min(size / p.w, size / p.h), w = p.w * k, h = p.h * k
    const [x, y] = place ? [bar.x + bar.w - w * .55, bar.y + bar.h * .5 - h * .75] : [Math.max(W * .02, left - w * .8), top - h * .25], short = Math.min(W, H), over = x < LABEL.end * short ? LABEL.under * short : H * .02
    return [{ id: uid(), kind: 'image' as const, asset: p.key, url: p.url, name: names.sticker(i + 1), rotation: place ? .16 : -.2, flip: false, x: Math.round(x), y: Math.round(Math.max(over, y)), w: Math.round(w), h: Math.round(h) }]
  })
}
