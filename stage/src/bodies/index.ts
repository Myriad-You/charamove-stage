import { pixelRatio } from '../quality'
import { getLocale, tr } from '../i18n'
import { Player, type PlayerOptions } from '@livliv-dev/player'
import { BodyPlayer, type Body } from '@livliv-dev/player/body'
import { PngBody } from '@livliv-dev/player/png'
import { VrmBody } from '@livliv-dev/player/vrm'
import { FigureBody } from './figure'
import { localModels, type ModelRef } from '../scene'
import { files as keptFiles } from '../vault'
import type { Format } from './formats'
export { can, type Format } from './formats'
export const formatOf = (ref: ModelRef): Format => ref.type === 'files' ? ref.format ?? 'livliv' : 'livliv'
export type StagePlayer = Player | BodyPlayer
/** what draws each format but Stage's own, which the Player draws itself */
const BODIES = { png: () => new PngBody(), vrm: () => new VrmBody(), figure: () => new FigureBody() } satisfies Record<Exclude<Format, 'livliv'>, () => Body>
export function makePlayer(canvas: HTMLCanvasElement, format: Format, options: PlayerOptions = {}): StagePlayer {
  const o = { followPointer: false as const, maxPixelRatio: pixelRatio(), lang: getLocale(), ...options }
  return format === 'livliv' ? new Player(canvas, o) : new BodyPlayer(canvas, BODIES[format](), o)
}
export async function sourceOf(ref: ModelRef): Promise<string | Map<string, Blob>> {
  if (ref.type === 'url') return ref.url
  const files = localModels.get(ref.key) ?? await keptFiles(ref.key)
  if (!files) throw new Error(tr("这台电脑上没有这个导入的角色，请重新导入"))
  localModels.set(ref.key, files)
  return files
}

export function setPixelated(player: StagePlayer, value: boolean) {
  if (player instanceof BodyPlayer && player.body instanceof PngBody) player.body.pixelated = value
}
