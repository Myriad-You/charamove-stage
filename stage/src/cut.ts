// Going to another scene. One that comes behind a curtain (Scene.wipe) is changed only once the curtain covers all of the
// picture, and only while somebody may be watching: with no output on, in the editor, it is there at once, as any other.
// The scene asked for last is the one gone to; asked for again while the curtain opens, another follows it across.
// store.switchScene is the cut itself: what has to be there at once (OBS changed already: obs.ts) goes by that, and
// whatever else is gone to meanwhile is the last word too.
import { isOutput, onMsg, outputOpen, post } from './link'
import { store, type Scene } from './scene'
import { CLOSE, HOLD, WIPE, wipeTime, type Play, type Wipe } from './wipe'

let plays: Play[] = []
/** the scene waited for, and the curtain that is closing for it */
let next: { scene: string; play: string } | null = null
let shown = store.get().id
/** pictures: what the scene behind it needs (asset keys), to be there when it opens */
type Told = (play: Play, pictures: readonly string[]) => void
const listeners = new Set<Told>()
/** told of each one as it begins, waits for another scene, and opens; of those on now, at once */
export function onWipe(f: Told) { listeners.add(f); for (const p of plays) f(p, []); return () => { listeners.delete(f) } }
/** the ones on now, the first behind */
export const wipesNow = (now = Date.now()) => plays = plays.filter((p) => wipeTime(p, now) < WIPE)

const picturesOf = (s: Scene | undefined) => s ? [...(s.backgroundAsset ? [s.backgroundAsset] : []), ...s.items.flatMap((i) => i.kind === 'image' && !i.hidden && i.asset ? [i.asset] : [])] : []
function tell(play: Play, scene?: Scene) {
  const pictures = picturesOf(scene)
  if (!isOutput && outputOpen()) post({ t: 'wipe', play, pictures })
  listeners.forEach((f) => f(play, pictures))
}

let output = () => false
/** what says that the stage is going out (WipeLayer.tsx gives it: an output window, a recording, a co-stream, a live) */
export const outputBy = (on: () => boolean) => { output = on }
const watched = () => output() || store.mode() === 'show'
/** the curtain a scene comes behind, unless it was taken off */
export const wipeOf = (s: Scene): Wipe | null => s.wipe && !s.wipe.off ? s.wipe : null

/** goes to a scene; false when there is none, or it is the one shown */
export function goTo(id: string): boolean {
  const scene = store.project().scenes.find((s) => s.id === id)
  if (!scene) return false
  if (next) {
    next.scene = id
    const play = plays.find((p) => p.id === next!.play)
    if (play) tell(play, scene)
    return true
  }
  if (id === store.get().id) return false
  const wipe = wipeOf(scene)
  if (!wipe || !watched()) return store.switchScene(id)
  const play: Play = { id: Math.random().toString(36).slice(2, 10), wipe, at: Date.now(), open: null }
  plays = [...wipesNow(), play]; next = { scene: id, play: play.id }
  tell(play, scene)
  setTimeout(() => cover(play.id), CLOSE)
  return true
}

/** the one waited for is let go: the picture went elsewhere meanwhile, and the curtain opens on the scene shown */
export function stayHere() { next = null }

/** all covered: the scene is changed, and it opens a moment later, once the output window has had time to draw it */
function cover(id: string) {
  if (next?.play === id) { const { scene } = next; next = null; store.switchScene(scene) }
  const play = plays.find((p) => p.id === id)
  if (!play || play.open !== null) return
  const open = { ...play, open: Date.now() + HOLD }
  plays = plays.map((p) => p.id === id ? open : p); tell(open)
}
/** a page out of sight has its timers held back; what still runs there asks now and then (outputFeed.ts) */
export function keepTime(now = Date.now()) { for (const p of plays) if (p.open === null && now >= p.at + CLOSE) cover(p.id) }

/** a window told late (a busy machine) still shows the new scene all covered first, for a frame or two */
const COVERED = 60
if (isOutput) onMsg((m) => {
  if (m.t !== 'wipe') return
  const now = Date.now(), at = wipesNow(now).findIndex((p) => p.id === m.play.id), closed = at >= 0 && plays[at].open === null
  const play = closed && m.play.open !== null ? { ...m.play, open: Math.max(m.play.open, now + COVERED) } : m.play
  plays = at < 0 ? [...plays, play] : plays.map((p, i) => i === at ? play : p)
  listeners.forEach((f) => f(play, m.pictures))
})
else {
  // gone to some other way meanwhile (OBS, an undo, another project): that is where it stays
  store.subscribe(() => { const id = store.get().id; if (id !== shown) { shown = id; next = null } })
  onMsg((m) => { if (m.t === 'hello') for (const play of wipesNow()) post({ t: 'wipe', play, pictures: [] }) })
}
