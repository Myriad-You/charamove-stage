// The editor and its output window (?output=1: only the stage, for OBS to capture), linked by a BroadcastChannel
// (same origin, same browser). The editor is the one truth: it sends the scene, the conversation and, every frame,
// each character's pose as it drew it; the characters' pictures are copied from the editor's own canvases
// (output/pictures.ts), so both show the same frame, and only the editor makes a sound. The editor sends poses only
// while an output says it is open.
import type { PlaybackPose } from '@livliv-dev/player'
import type { Flight } from './throwPlan'
import type { Play } from './wipe'
import { features } from './core/platform'
const query = new URLSearchParams(location.search)
export const isOutput = query.has('output')
/** the output window is see-through (&clear=1: a scene of the project is transparent, and the shell made it so) */
export const isClear = query.has('clear')

export type Msg =
  | { t: 'hello'; clear: boolean } | { t: 'alive'; clear: boolean } | { t: 'bye' }  // output -> editor; clear: it is see-through
  | { t: 'scene'; scene: unknown } | { t: 'conv'; conv: unknown } | { t: 'close' }  // editor -> output
  | { t: 'pose'; id: string; pose: PlaybackPose }
  | { t: 'assets'; key: string; files: [string, Blob][] }
  | { t: 'mark'; on: boolean }                                                  // the LivLiv mark in the corner (outputFeed.ts)
  | { t: 'widgets'; live: unknown }                                             // what the 直播素材 show (widgetFeed.ts)
  | { t: 'throw'; flight: Flight; ago: number } | { t: 'throws-clear' }        // audience throws (throws.ts)
  | { t: 'wipe'; play: Play; pictures: readonly string[] }                     // the curtain between two scenes (cut.ts)

const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('livliv-stage') : null
const handlers = new Set<(m: Msg) => void>()
if (ch) ch.onmessage = (e) => handlers.forEach((f) => f(e.data as Msg))

export const post = (m: Msg) => ch?.postMessage(m)
export const onMsg = (f: (m: Msg) => void) => { handlers.add(f); return () => { handlers.delete(f) } }

// editor: is an output window open (it says so every 2 s)?
let seen = 0
/** when an output window was last asked for (0: none waiting to say hello) */
let asked = 0
/** whether the window is see-through: as asked for, then as it says itself (an editor that reloads finds it open) */
let clearOne = false
if (!isOutput) onMsg((m) => {
  if (m.t === 'hello' || m.t === 'alive') { seen = performance.now(); if (typeof m.clear === 'boolean') clearOne = m.clear }
  else if (m.t === 'bye') seen = asked = 0
})
export const outputOpen = () => !isOutput && seen > 0 && performance.now() - seen < 5000

/** opens the output window at the scene's own pixels, for OBS to capture it sharp, or as big as fits the screen (the
 *  40 leaves room for a title bar). clear: a see-through window (outputClear), which the shell makes (security.ts).
 *  It keeps its opener (no noopener): it copies the characters the editor drew (output/pictures.ts), which takes one
 *  process for both, and holds no WebGL context of its own (contexts.ts). It has no name, or the one told to go just
 *  before would be found by it and be the new one: one asked for under 5 s ago that hasn't said hello yet is not asked
 *  for again */
export function openOutput(w: number, h: number, clear: boolean) {
  if (asked && seen < asked && performance.now() - asked < 5000) return
  asked = performance.now(); clearOne = clear
  // one still open that went quiet (covered and slowed down, so it stopped saying it is alive) is told to go, so the
  // new one isn't a second
  post({ t: 'close' })
  const k = Math.min(1 / (window.devicePixelRatio || 1), screen.availWidth / w, (screen.availHeight - 40) / h)
  const opened = window.open(`${location.pathname}?output=1${clear ? '&clear=1' : ''}`, '_blank', `width=${Math.round(w * k)},height=${Math.round(h * k)}`)
  if (!opened) asked = 0  // the browser refused it: pressing again asks again
}

/** whether the output window is to be see-through: in the desktop app, when any scene of the project is transparent.
 *  A see-through window shows an opaque scene as it is, while a window can't change once open: one opened for the scene
 *  showing would have to close and open again on every switch between an opaque scene and a transparent one, and OBS's
 *  window capture (which goes by the window) would lose it, black on air */
export const outputClear = (project: { scenes: readonly { background: string }[] }, shell = features.shell) =>
  shell && project.scenes.some((s) => s.background === 'transparent')

/** whether the open output window would have to open again to show this project: a see-through one shows every scene,
 *  an opaque one no transparent scene */
export const outputNeedsClear = (clear: boolean) => clear && !clearOne

export function closeOutput() { post({ t: 'close' }); seen = asked = 0 }

/** the scene's size, or whether the project needs a see-through window, changed: only a new window can take that */
export function reopenOutput(w: number, h: number, clear: boolean) {
  closeOutput()
  setTimeout(() => openOutput(w, h, clear), 300)
}
