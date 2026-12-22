// The curtain of a 转场 (wipe.ts) drawn on a 2D canvas, the same for the same moment in the editor, the output window
// (WipeLayer.tsx) and a video (render.ts). It goes across from the left: a sheet in fill1 first, the set's paper a
// little after it, both with scalloped edges, wide enough that nothing of the picture shows while they stand still.
import { mix } from './kitTheme'
import { CLOSE, HOLD, WIPE, type Wipe } from './wipe'
import { bulge, scallops } from './widgetPaint'

type G = CanvasRenderingContext2D
/** a sticker as it can be drawn */
export type Drawable = CanvasImageSource & { width: number; height: number }
/** how long the paper is behind the sheet in front of it, both ways (ms) */
const BEHIND = 34
/** in and out slowly */
const ease = (k: number) => .5 - Math.cos(Math.PI * Math.min(1, Math.max(0, k))) / 2
/** measures on a stage W × H: a scallop's width, how far it rises, the paper's band inside its edge, how far each sheet
 *  goes past the picture's edge as it stands still */
export function wipeSize(W: number, H: number) {
  const k = Math.min(W, H) / 1080, lobe = 104 * k, rise = lobe * .33, band = 40 * k
  return { k, lobe, rise, band, past: band + rise + 12 * k }
}
/** where the two sheets are at `t` ms (0..WIPE): the left and the right line their scallops stand on */
export function sheets(W: number, H: number, t: number) {
  const { past } = wipeSize(W, H), width = W + 2 * past, go = CLOSE - BEHIND
  const at = (late: number) => {
    const s = t < CLOSE ? ease((t - late) / go) - 1 : ease((t - CLOSE - HOLD - BEHIND + late) / go)
    return { x0: s * (width + past) - past, x1: s * (width + past) + W + past }
  }
  return { first: at(0), paper: at(BEHIND) }
}

/** a sheet from x0 to x1, over the whole height and past it, scalloped down both sides */
function sheet(g: G, x0: number, x1: number, H: number, lobe: number) {
  const { n, each } = scallops(H + lobe * 2, lobe), top = -lobe, r = each * .55, pen: [number, number] = [x1, top]
  g.beginPath(); g.moveTo(x0, top); g.lineTo(x1, top)
  for (let i = 1; i <= n; i++) bulge(g, pen, x1, top + each * i, r)
  g.lineTo(x0, pen[1]); pen[0] = x0
  for (let i = n - 1; i >= 0; i--) bulge(g, pen, x0, top + each * i, r)
  g.closePath()
}

/** `t`: ms since it began to close (0..WIPE); pics: its stickers by key, those that are loaded */
export function paintWipe(g: G, W: number, H: number, wipe: Wipe, t: number, pics: ReadonlyMap<string, Drawable>) {
  if (t <= 0 || t >= WIPE) return
  const { k, lobe, band } = wipeSize(W, H), { first, paper } = sheets(W, H, t)
  g.save(); g.lineJoin = 'round'; g.strokeStyle = wipe.line; g.lineWidth = 3.4 * k
  sheet(g, first.x0, first.x1, H, lobe); g.fillStyle = wipe.fill1; g.fill(); g.stroke()
  sheet(g, paper.x0, paper.x1, H, lobe); g.fillStyle = wipe.paper; g.fill(); g.stroke()
  // inside the paper's band, the set's wall in stripes
  const x = paper.x0 + band, w = paper.x1 - paper.x0 - 2 * band, n = Math.max(4, Math.round(w / (92 * k))), each = w / n
  g.fillStyle = wipe.wall; g.fillRect(x, -9, w, H + 18)
  g.fillStyle = mix(wipe.wall, wipe.paper, .5); for (let i = 1; i < n; i += 2) g.fillRect(x + each * i, -9, each, H + 18)
  g.lineWidth = 2.4 * k; g.strokeRect(x, -9, w, H + 18)
  stickers(g, W, H, (paper.x0 + paper.x1) / 2, wipe, pics)
  g.restore()
}

/** the stickers in a row across the middle, the one in the middle biggest and a little higher */
function stickers(g: G, W: number, H: number, cx: number, wipe: Wipe, pics: ReadonlyMap<string, Drawable>) {
  const shown = wipe.stickers.flatMap((s) => pics.get(s.key) ?? [])
  if (!shown.length) return
  const size = Math.min(W * .22, H * .3), mid = (shown.length - 1) / 2
  shown.forEach((p, i) => {
    const off = i - mid, s = size * (off ? .86 : 1), k = Math.min(s / p.width, s / p.height)
    g.save(); g.translate(cx + off * size * 1.3, H / 2 + Math.abs(off) * size * .08); g.rotate(off * .12)
    g.drawImage(p, -p.width * k / 2, -p.height * k / 2, p.width * k, p.height * k); g.restore()
  })
}
