// The part of a Charamove figure that needs its player (@myriad-you/figure-player), loaded with the first figure
// (bodies/figure.ts). The stage draws the package on a canvas of its own; the driving only follows what the pose asks:
// the idle motion, the blinks, the speech and the tracking are the BodyPlayer's, the same as every character's. The
// breath, the hair's and the clothes' physics are the figure's own.
import { ANIME25D_PLAYBACK_VERSIONS_READ, Anime25DBasicDriving, Anime25DStage, isAnime25DPlayback, readAnime25DPlayback, type Anime25DPlayback, type Anime25DPlaybackDocument } from '@myriad-you/figure-player'
import { newerPlayback, playbackIn } from './figureFiles'
import { figureExpressions, type DriverPatch, type FigureExpressions } from './figureMap'

class PoseDriving extends Anime25DBasicDriving {
  /** a turn of the body the pose asks for is taken as far as it is asked; without one the body follows the head by itself */
  override readonly directedBodyWeight = (control: string) => control === 'torsoTurn' ? Math.min(1, Math.abs(this.shared.current.torsoTurn) * 2) : 0
  constructor() {
    super()
    this.set({ idleSway: false, autoBlink: false, followPointer: false })
  }
  override step(dt: number, time: number) {
    super.step(dt, time)
    // the lids as the pose has them: eased like the rest, a blink (shut within 75 ms) would never close them
    const { current } = this.shared
    current.lidL = Math.min(1, Math.max(0, this.target.lidL))
    current.lidR = Math.min(1, Math.max(0, this.target.lidR))
  }
}

export type LoadedFigure = {
  stage: Anime25DStage
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  playback: Anime25DPlayback
  expressions: FigureExpressions
  drive(patch: DriverPatch): void
  dispose(): void
}

/** the playback of a package's JSON, checked whole (the stage itself doesn't check); null when it is none this player
 *  reads */
export function readPlayback(json: unknown): Anime25DPlaybackDocument | null {
  const playback = playbackIn(json)
  return isAnime25DPlayback(playback) ? playback : null
}

/** the version of a package only a later player reads; null for any other */
export const newerPackage = (json: unknown) => newerPlayback(playbackIn(json), ANIME25D_PLAYBACK_VERSIONS_READ)

/** a figure ready to draw. What fails leaves nothing behind */
export async function loadFigure(playback: Anime25DPlaybackDocument, atlas: Blob): Promise<LoadedFigure> {
  const canvas = document.createElement('canvas'), driving = new PoseDriving(), held = readAnime25DPlayback(playback)
  const stage = new Anime25DStage(canvas, playback, undefined, driving, driving.shared)
  const url = URL.createObjectURL(atlas)
  try { await stage.loadAtlas(url) }
  catch (e) { stage.dispose(); throw e }
  finally { URL.revokeObjectURL(url) }
  return {
    stage, canvas, gl: canvas.getContext('webgl2')!, playback: held,
    expressions: figureExpressions(new Set(held.layers.map((l) => String(l.role))), stage.armVariantGestures()),
    drive: (patch) => driving.set(patch),
    dispose: () => stage.dispose(),
  }
}
