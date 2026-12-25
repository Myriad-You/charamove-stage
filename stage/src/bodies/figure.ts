// A Charamove figure (a layered 2.5D portrait: docs/format.md of @myriad-you/figure-player) as a body on a BodyPlayer: its
// package is manifest.json, which holds the playback, and atlas.png. The figure's player sizes the canvas it draws on by
// its own picture, and the stage sizes a character's by its box, so the figure is drawn apart and copied in, placed and
// scaled by the pose. The player is loaded with the first figure, so a stage without one doesn't carry it.
import { LivLivError, type AnchorName, type AttachmentAnchor, type Body, type Pose } from '@livliv-dev/player/body'
import { driverOf, placeFigure, similarity, spread, through, type Placement } from './figureMap'
import type { LoadedFigure } from './figureStage'

const part = () => import('./figureStage')
/** how much the picture is drawn larger for, at most: a closer look is drawn sharp in steps, not a new size each frame */
const ZOOM_STEP = 0.5, ZOOM_MAX = 2

/** the player's failure in the words of every other character's (modelCheck.ts refused) */
function inWords(e: unknown): unknown {
  const code = (e as { name?: string; code?: string } | null)?.name === 'FigureError' ? (e as { code: string }).code : ''
  if (!code) return e
  const as = code === 'anime25dWebglFailed' ? 'no-webgl' : code === 'anime25dPlaybackVersion' ? 'newer-format' : 'invalid'
  return new LivLivError(as, (e as Error).message, { cause: e })
}

export class FigureBody implements Body {
  readonly format = 'figure'
  private figure: LoadedFigure | null = null
  private shown: HTMLCanvasElement | null = null
  private g: CanvasRenderingContext2D | null = null
  private size = ''
  private place: Placement | null = null
  private out = { w: 1, h: 1 }
  /** the points measured of a drawing, by how many it has (spread) */
  private points = new Map<number, number[]>()
  /** where the parts are in the frame drawn last, worked out when a prop asks */
  private anchors: Partial<Record<AnchorName, AttachmentAnchor>> | null = null

  attach(canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')
    if (!this.g) throw new LivLivError('canvas-in-use', 'this canvas already draws with WebGL: a figure needs a canvas of its own')
    this.shown = canvas
  }

  async load(files: Map<string, Blob>) {
    const manifest = files.get('manifest.json'), atlas = files.get('atlas.png')
    if (!manifest || !atlas) throw new LivLivError('missing-file', 'a figure needs manifest.json and atlas.png')
    let json: unknown
    try { json = JSON.parse(await manifest.text()) } catch (e) { throw new LivLivError('invalid', 'manifest.json is not JSON', { cause: e }) }
    const { loadFigure, newerPackage, readPlayback } = await part()
    // one that comes with a project or from a friend wasn't imported here, where modelCheck.ts says the same
    const newer = newerPackage(json)
    if (newer !== null) throw new LivLivError('newer-format', `version ${newer}`)
    const playback = readPlayback(json)
    if (!playback) throw new LivLivError('invalid', 'manifest.json holds no figure this player reads')
    let next: LoadedFigure
    try { next = await loadFigure(playback, atlas) } catch (e) { throw inWords(e) }
    if (next.gl.isContextLost()) { next.dispose(); throw new LivLivError('context-lost', 'the figure lost its WebGL context while it loaded') }
    this.figure?.dispose()
    this.figure = next; this.size = ''; this.place = null; this.anchors = null
    // the context that can be lost is the hidden canvas's: the player listens on the one on the page
    next.canvas.addEventListener('webglcontextlost', () => { if (this.figure === next) this.shown?.dispatchEvent(new Event('webglcontextlost')) })
    const name = files.get('name.txt')
    return { name: (name ? (await name.slice(0, 200).text()).trim() : '') || 'Figure', expressions: next.expressions.list }
  }

  context() { return this.figure?.gl ?? null }

  render(canvas: HTMLCanvasElement, pose: Pose, w: number, h: number, dt: number) {
    const f = this.figure, g = (this.g ??= canvas.getContext('2d'))
    if (!f || !g) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    const zoom = Math.min(ZOOM_MAX, Math.max(1, Math.ceil(pose.move.s / ZOOM_STEP) * ZOOM_STEP)), size = `${w}x${h}x${zoom}`
    if (size !== this.size) { this.size = size; f.stage.resize(w * zoom, h * zoom, 1) }
    f.drive(driverOf(pose, f.expressions.drivers))
    f.stage.tick(dt)
    const p = this.place = placeFigure(f.playback.pixelCanvas, w, h, pose.move)
    this.out = { w, h }; this.anchors = null
    g.clearRect(0, 0, w, h)
    g.imageSmoothingQuality = 'high'
    g.drawImage(f.canvas, p.x, p.y, p.w, p.h)
  }

  /** the face as drawn at rest: what the idle motion and the pointer look from */
  head() {
    const f = this.figure, p = this.place
    if (!f || !p) return { x: 0.5, y: 0.3, rx: 0.15, ry: 0.12 }
    const face = f.playback.anchors.face, { w, h } = this.out
    return { x: (p.x + face.cx * p.scale) / w, y: (p.y + face.cy * p.scale) / h, rx: (face.x1 - face.x0) / 2 * p.scale / w, ry: (face.y1 - face.y0) / 2 * p.scale / h }
  }

  anchor(name: AnchorName) {
    const at = (this.anchors ??= this.measure())[name]
    return at ? { ...at } : null
  }

  /** the head's and the body's places: how the face's and the clothes' drawings went from where they were drawn to where
   *  they are, and the points taken along */
  private measure(): Partial<Record<AnchorName, AttachmentAnchor>> {
    const f = this.figure, p = this.place
    if (!f || !p) return {}
    const { w, h } = this.out, seen = f.stage.inspect(), { face, eyeL, eyeR, bodyPivot, neckBottom } = f.playback.anchors
    const moved = (role: string) => {
      const layer = seen.layers.find((l) => l.role === role)
      if (!layer) return null
      // some of its points say it as well as all of them, thousands every frame a prop is worn
      const n = layer.placed.length >> 1, from: number[] = [], to: number[] = []
      let some = this.points.get(n)
      if (!some) this.points.set(n, some = spread(n))
      for (const i of some) { const q = seen.draw({ x: layer.placed[2 * i], y: layer.placed[2 * i + 1] }); from.push(layer.rest[2 * i], layer.rest[2 * i + 1]); to.push(q.x, q.y) }
      return similarity(from, to)
    }
    const still = { a: 1, b: 0, c: 0, d: 0 }, head = moved('face') ?? still, body = moved('topwear') ?? still
    const at = (m: typeof still, x: number, y: number, rx: number): AttachmentAnchor => {
      const [cx, cy] = through(m, x, y), [ex, ey] = through(m, x + rx, y)
      return { x: (p.x + cx * p.scale) / w, y: (p.y + cy * p.scale) / h, rotation: Math.atan2(ey - cy, ex - cx), scale: Math.hypot(ex - cx, ey - cy) * 2 * p.scale / w }
    }
    const faceW = face.x1 - face.x0, faceH = face.y1 - face.y0
    const eyes = eyeL && eyeR ? { x: (eyeL.icx + eyeR.icx) / 2, y: (eyeL.icy + eyeR.icy) / 2 } : { x: face.cx, y: face.cy + faceH * 0.05 }
    let top = face.y0
    for (const l of seen.layers) if (l.role === 'front-hair' || l.role === 'back-hair') for (let i = 1; i < l.rest.length; i += 2) top = Math.min(top, l.rest[i])
    return {
      head: at(head, face.cx, face.cy, faceW * 0.6),
      eyes: at(head, eyes.x, eyes.y, faceW * 0.35),
      crown: at(head, face.cx, top, faceW * 0.6),
      body: at(body, bodyPivot.x, neckBottom + faceW * 0.45, faceW),
    }
  }

  dispose() { const f = this.figure; this.figure = null; this.place = null; this.anchors = null; f?.dispose() }
}
