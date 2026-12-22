// A picture with an opening (ImageItem.hole): what lies under it is seen through there. The game scene's frame has one
// (kitAssemble.ts), so the wall behind it is open just where the frame stands, wherever the streamer moves it, and OBS
// shows the game through. Only pictures under it are cut, by a path in their own box: on the stage (Stage.tsx) and on
// a canvas (paint.ts) the same one.

/** in shares of the picture's box; r: how round its corners are, in shares of the width */
export type Hole = { x: number; y: number; w: number; h: number; r: number }

const share = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1
/** one that can be used, or none */
export function readHole(value: unknown): Hole | undefined {
  const v = value as Hole | null | undefined
  return v && typeof v === 'object' && share(v.x) && share(v.y) && share(v.w) && share(v.h) && share(v.r) && v.w > 0 && v.h > 0 ? { x: v.x, y: v.y, w: v.w, h: v.h, r: v.r } : undefined
}

type At = { x: number; y: number; w: number; h: number; rotation?: number; flip?: boolean }
/** an item as far as this goes (told by shape: scene.ts uses this file) */
type Thing = At & { kind: string; hidden?: boolean; attachment?: unknown; hole?: Hole }
/** from a point in one's box to the stage, and from the stage to a point in another's: turned, then mirrored, about its middle */
const out = (b: At, x: number, y: number): [number, number] => {
  const a = b.rotation ?? 0, dx = (b.flip ? -1 : 1) * (x - b.w / 2), dy = y - b.h / 2
  return [b.x + b.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), b.y + b.h / 2 + dx * Math.sin(a) + dy * Math.cos(a)]
}
const into = (b: At, x: number, y: number): [number, number] => {
  const a = b.rotation ?? 0, dx = x - b.x - b.w / 2, dy = y - b.y - b.h / 2
  return [b.w / 2 + (b.flip ? -1 : 1) * (dx * Math.cos(a) + dy * Math.sin(a)), b.h / 2 - dx * Math.sin(a) + dy * Math.cos(a)]
}

/** what is left of a picture under others with an opening, as a path in its own box (even-odd), or null: all of it */
export function openPath<T extends Thing>(item: Thing, items: readonly T[]): string | null {
  const over = item.attachment ? [] : items.slice(items.indexOf(item as T) + 1).filter((i): i is T & { hole: Hole } => i.kind === 'image' && !i.hidden && !i.attachment && !!i.hole)
  if (!over.length) return null
  const holes = over.map((o) => {
    const x = o.hole.x * o.w, y = o.hole.y * o.h, w = o.hole.w * o.w, h = o.hole.h * o.h, r = Math.min(o.hole.r * o.w, w / 2, h / 2), c = r * .4477
    const p = (px: number, py: number) => into(item, ...out(o, x + px, y + py)).map((n) => n.toFixed(2)).join(' ')
    return `M${p(r, 0)}L${p(w - r, 0)}C${p(w - c, 0)} ${p(w, c)} ${p(w, r)}L${p(w, h - r)}C${p(w, h - c)} ${p(w - c, h)} ${p(w - r, h)}L${p(r, h)}C${p(c, h)} ${p(0, h - c)} ${p(0, h - r)}L${p(0, r)}C${p(0, c)} ${p(c, 0)} ${p(r, 0)}Z`
  })
  return `M0 0H${item.w}V${item.h}H0Z${holes.join('')}`
}
