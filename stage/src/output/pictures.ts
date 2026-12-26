// The characters' pictures, from the editor to its output window. The output is opened by the editor, on the same origin
// and in the same process (link.ts openOutput), so each character the editor has just drawn is copied straight into the
// output's own canvas: no second player, model, textures or WebGL context there, and both windows show the same frame.
// An output with no editor to reach (its address opened by hand) loads the characters itself and draws the poses it is
// sent (Stage.tsx CharacterView, Actor.follow).
// Plain functions called across the two windows: the editor holds what the output gave it, and the output leaves when
// its page goes; an editor that reloads is found again at its next pose.
import type { AnchorSource } from '../attachments'
import { isOutput, onMsg } from '../link'

/** one canvas of the output window: given the canvas the editor just drew on, it copies it. A character is drawn at the
 *  scene's own pixels however the stage is zoomed (the zoom is a CSS transform), so the copy is as sharp as in the editor */
type View = (from: HTMLCanvasElement) => void
/** what the editor leaves on its window for the output it opens */
type Cast = { watch: (id: string, view: View) => () => void; parts: (id: string) => AnchorSource | undefined }
type CastWindow = { stageCast?: Cast }

// ---------------------------------------------------------------- the editor's side

const views = new Map<string, Set<View>>()

/** App mounts it once; `parts`: where a character's head, hands… are in its last frame, for the props on it */
export function offerPictures(parts: Cast['parts']) {
  const cast: Cast = {
    parts,
    watch(id, view) {
      const of = views.get(id) ?? new Set()
      views.set(id, of.add(view))
      return () => { of.delete(view); if (!of.size && views.get(id) === of) views.delete(id) }
    },
  }
  const w = window as CastWindow
  w.stageCast = cast
  return () => { if (w.stageCast === cast) delete w.stageCast; views.clear() }
}

/** a character was drawn on `canvas`: the output showing it gets the frame */
export function pictureDrawn(id: string, canvas: HTMLCanvasElement) {
  for (const view of views.get(id) ?? []) try { view(canvas) } catch { views.get(id)?.delete(view) }  // its window is gone
}

/** the editor: a copy of the character's next frame, as a WebGL canvas can be read only while it is being drawn; null
 *  when none comes in time (it is still loading, or failed) */
export function nextPicture(id: string, wait = 3000): Promise<HTMLCanvasElement | null> {
  return new Promise((done) => {
    const of = views.get(id) ?? new Set()
    const end = (still: HTMLCanvasElement | null) => { clearTimeout(timer); of.delete(view); if (!of.size && views.get(id) === of) views.delete(id); done(still) }
    const view: View = (from) => {
      if (!from.width || !from.height) return
      const still = document.createElement('canvas'); still.width = from.width; still.height = from.height
      still.getContext('2d')?.drawImage(from, 0, 0); end(still)
    }
    const timer = setTimeout(() => end(null), wait)
    views.set(id, of.add(view))
  })
}

// ---------------------------------------------------------------- the output's side

function editorCast(): Cast | null {
  try { return isOutput ? (window.opener as CastWindow | null)?.stageCast ?? null : null } catch { return null }  // opened by another site
}
/** this is an output window with its editor in reach. Settled as it opens: it doesn't change over mid-stream */
export const copiesPictures = !!editorCast()
// …but for the web, where another tab can become the editor (tabs.ts) and this window can't reach it: poses then come for
// a while with no pictures to copy, and the characters would stand still. Loaded again, it draws them itself. An editor
// that only reloads sends no poses until its pictures are there
if (copiesPictures) {
  let since = 0, last = 0
  onMsg((m) => {
    if (m.t !== 'pose') return
    const now = performance.now()
    if (editorCast() || now - last > 500) since = now
    last = now
    if (now - since > 2000) { since = now; location.reload() }
  })
}

export const editorParts = (id: string) => { try { return editorCast()?.parts(id) } catch { return undefined } }

const drawnHere = new Set<(id: string) => void>()
/** the output: a character's new frame is in its canvas */
export const onPicture = (f: (id: string) => void) => { drawnHere.add(f); return () => { drawnHere.delete(f) } }

/** the output: `canvas` shows the character `id` as the editor draws it */
export function showPicture(id: string, canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')
  const view: View = (from) => {
    if (!g || !from.width || !from.height) return
    if (canvas.width !== from.width || canvas.height !== from.height) { canvas.width = from.width; canvas.height = from.height }
    else g.clearRect(0, 0, canvas.width, canvas.height)
    g.drawImage(from, 0, 0)
    drawnHere.forEach((f) => f(id))
  }
  let cast: Cast | null = null, unwatch = () => {}
  const leave = () => { try { unwatch() } catch { /* the editor it was watching reloaded */ } unwatch = () => {}; cast = null }
  const join = () => {
    const now = editorCast()
    if (!now || now === cast) return
    leave()
    cast = now; unwatch = now.watch(id, view)
  }
  join()
  // an editor that reloaded offers a new cast; it sends poses again once it hears this window
  const off = onMsg((m) => { if (m.t === 'pose' && m.id === id) join() })
  window.addEventListener('pagehide', leave)
  return () => { off(); leave(); window.removeEventListener('pagehide', leave) }
}
