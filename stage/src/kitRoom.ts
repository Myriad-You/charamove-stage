// Where the things of a set stand when it is put in (kitAssemble.ts): the room's six large ones in the chat, some of
// them on the cover, the quiet screens' five. Each is an item of its own, so this is only where they start: the
// streamer drags them, makes them bigger or takes them out. In shares of the stage; what is on a wall hangs from its
// box's top, what stands on a floor or a ledge stands on its box's bottom.
import type { ImageItem } from './scene'

type Pic = { key: string; url: string; w: number; h: number }
type Spot = { x: number; y: number; w: number; h: number; on: 'wall' | 'floor'; /** waits, not shown, for the streamer */ off?: true; /** starts right of the label that says the host is an AI */ clear?: true }
/** in the order of the sheet (kitPrompt.ts): on the wall the widest, a lesser one, what is strung up; on the floor the
 *  largest and two lesser. The viewers' lines are on the left, the cast in the middle */
const ROOM: Spot[] = [
  { x: .645, y: .05, w: .235, h: .42, on: 'wall' }, { x: .878, y: .11, w: .118, h: .26, on: 'wall' }, { x: .05, y: .012, w: .235, h: .17, on: 'wall', clear: true },
  { x: .655, y: .5, w: .33, h: .46, on: 'floor' }, { x: .835, y: .645, w: .16, h: .34, on: 'floor' }, { x: .165, y: .82, w: .125, h: .17, on: 'floor' },
]
/** beside and over the heads: the desk, its top at .72, and the viewers' lines leave room for one on the floor */
const TALL_ROOM: Spot[] = [
  { x: .6, y: .235, w: .43, h: .27, on: 'wall' }, { x: .02, y: .27, w: .27, h: .14, on: 'wall' }, { x: .02, y: .01, w: .5, h: .09, on: 'wall', clear: true },
  { x: .6, y: .5, w: .56, h: .245, on: 'floor' }, { x: .3, y: .84, w: .32, h: .11, on: 'floor', off: true }, { x: .68, y: .84, w: .26, h: .11, on: 'floor', off: true },
]
/** from left to right, the first and the last hanging down at the sides */
const SILL: Spot[] = [
  { x: -.005, y: -.012, w: .15, h: .93, on: 'wall' }, { x: .16, y: .6, w: .12, h: .31, on: 'floor' }, { x: .64, y: .66, w: .19, h: .26, on: 'floor' }, { x: .285, y: .7, w: .13, h: .215, on: 'floor' }, { x: .855, y: -.012, w: .15, h: .93, on: 'wall' },
]
const TALL_SILL: Spot[] = [
  { x: -.02, y: -.006, w: .22, h: .62, on: 'wall' }, { x: .05, y: .72, w: .22, h: .16, on: 'floor' }, { x: .56, y: .74, w: .36, h: .14, on: 'floor' }, { x: .3, y: .77, w: .2, h: .11, on: 'floor' }, { x: .8, y: -.006, w: .22, h: .62, on: 'wall' },
]

/** what is strung up in the room hangs over the quiet screens' title too */
const STRUNG: Spot = { x: .31, y: .012, w: .38, h: .2, on: 'wall' }, TALL_STRUNG: Spot = { x: .2, y: .105, w: .6, h: .1, on: 'wall' }

/** a cover is a face and a few words: what isn't behind them, by its place in the sheet */
const COVER: [number, Spot][] = [[2, { x: .2, y: .01, w: .27, h: .145, on: 'wall', clear: true }], [1, { x: .878, y: .11, w: .118, h: .26, on: 'wall' }], [5, { x: .03, y: .83, w: .125, h: .16, on: 'floor' }]]
const TALL_COVER: [number, Spot][] = [[2, { x: .32, y: .004, w: .4, h: .05, on: 'wall', clear: true }]]

/** where the label ends at its longest, English on the site (paint.ts aiLabelBox), and a little below it, in shares of the
 *  stage's short side */
export const LABEL = { end: .24, under: .085 }

const placed = (spots: Spot[], pics: readonly Pic[], W: number, H: number, names: { thing: (n: number) => string }, uid: () => string): ImageItem[] => pics.slice(0, spots.length).map((p, i) => {
  const s = spots[i], k = Math.min(s.w * W / p.w, s.h * H / p.h), w = p.w * k, h = p.h * k
  // one at an edge of the stage stays at it, whatever its shape
  const at = s.x < 0 ? s.x * W : s.x + s.w > 1 ? (s.x + s.w) * W - w : s.x * W + (s.w * W - w) / 2, x = s.clear ? Math.max(at, LABEL.end * Math.min(W, H)) : at
  return { id: uid(), kind: 'image', asset: p.key, url: p.url, name: names.thing(i + 1), rotation: 0, flip: false, x: Math.round(x), y: Math.round(s.on === 'wall' ? s.y * H : (s.y + s.h) * H - h), w: Math.round(w), h: Math.round(h), ...(s.off ? { hidden: true } : {}) }
})
type Make = { names: { thing: (n: number) => string }; uid: () => string }
export const roomItems = (pics: readonly Pic[], W: number, H: number, { names, uid }: Make) => placed(H > W ? TALL_ROOM : ROOM, pics, W, H, names, uid)
export const coverItems = (pics: readonly Pic[], W: number, H: number, { names, uid }: Make) => (H > W ? TALL_COVER : COVER).flatMap(([i, spot]) => placed([spot], pics.slice(i, i + 1), W, H, { thing: () => names.thing(i + 1) }, uid))
export const strungItems = (pics: readonly Pic[], W: number, H: number, { names, uid }: Make) => placed([H > W ? TALL_STRUNG : STRUNG], pics.slice(2, 3), W, H, { thing: () => names.thing(3) }, uid)
export const sillItems = (pics: readonly Pic[], W: number, H: number, { names, uid }: Make) => placed(H > W ? TALL_SILL : SILL, pics, W, H, names, uid)
