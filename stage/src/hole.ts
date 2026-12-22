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

type Point = [number, number]
/** an opening's outline on the stage, its round corners in short lines */
function outline(o: At & { hole: Hole }): Point[] {
  const x = o.hole.x * o.w, y = o.hole.y * o.h, w = o.hole.w * o.w, h = o.hole.h * o.h, r = Math.min(o.hole.r * o.w, w / 2, h / 2), N = r > 0 ? 8 : 0
  return [[x + w - r, y + r, -1], [x + w - r, y + h - r, 0], [x + r, y + h - r, 1], [x + r, y + r, 2]].flatMap(([cx, cy, q]) => Array.from({ length: N + 1 }, (_, i): Point => { const a = (q + (N ? i / N : 0)) * Math.PI / 2; return out(o, cx + Math.cos(a) * r, cy + Math.sin(a) * r) }))
}
/** a convex shape in two along a line: what lies on the left of it (where another convex shape is), and what is out */
function split(shape: Point[], a: Point, b: Point): { left: Point[]; right: Point[] } {
  const side = (p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), left: Point[] = [], right: Point[] = []
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length], s = side(p), t = side(q)
    if (s >= 0) left.push(p); if (s <= 0) right.push(p)
    if ((s > 0 && t < 0) || (s < 0 && t > 0)) { const k = s / (s - t), m: Point = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; left.push(m); right.push(m) }
  })
  return { left, right }
}
const area = (p: Point[]) => p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1] }, 0) / 2
/** the outlines with nothing in two of them: of each, what the ones before it leave (an opening is convex, so that is
 *  a few convex pieces). Else where two openings lie over each other the even-odd rule would fill them again */
function apart(shapes: Point[][]): Point[][] {
  const done: Point[][] = [], turned = shapes.map((s) => area(s) < 0 ? [...s].reverse() : s)
  for (const shape of turned) {
    let rest = [shape]
    for (const other of turned.slice(0, turned.indexOf(shape))) rest = rest.flatMap((piece) => {
      const outside: Point[][] = []
      let inside = piece
      other.forEach((a, i) => { const b = other[(i + 1) % other.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return; const { left, right } = split(inside, a, b); if (right.length > 2 && Math.abs(area(right)) > .01) outside.push(right); inside = left })
      return outside
    })
    done.push(...rest)
  }
  return done
}

/** whether a point of a picture's own box (in shares of it) is in its opening */
export const inHole = (hole: Hole | undefined, x: number, y: number) => !!hole && x > hole.x && x < hole.x + hole.w && y > hole.y && y < hole.y + hole.h

/** what is left of a picture under others with an opening, as a path in its own box (even-odd), or null: all of it. One
 *  worn by a character, over or under, is left out of this */
export function openPath<T extends Thing>(item: Thing, items: readonly T[]): string | null {
  const over = item.attachment ? [] : items.slice(items.indexOf(item as T) + 1).filter((i): i is T & { hole: Hole } => i.kind === 'image' && !i.hidden && !i.attachment && !!i.hole)
  if (!over.length) return null
  return `M0 0H${item.w}V${item.h}H0Z` + apart(over.map(outline)).map((p) => 'M' + p.map(([x, y]) => into(item, x, y).map((n) => n.toFixed(2)).join(' ')).join('L') + 'Z').join('')
}
