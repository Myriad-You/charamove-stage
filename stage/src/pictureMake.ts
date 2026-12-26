// 画一张, as it runs (PictureMaker.tsx shows it). It lives here, not in the card: closed and opened again, the card still
// says a picture is being drawn, so it isn't asked and paid for twice, and one that is done finds its way to the stage.
import { useSyncExternalStore } from 'react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, failed, type ModelConfig } from './brain'
import { drawPicture, pictureService, type Draw } from './drawPicture'
import { tr } from './i18n'
import { UNSAVED } from './library'
import { picturePrompt } from './picturePrompt'
import { store, uid, type Scene } from './scene'
import { ui } from './shell/ui'
import { castPicture, standing, trimmed } from './stagePicture'
import type { Look } from './widgets'

type Picture = Awaited<ReturnType<typeof pictureFile>> & { what: Draw; name: string }
/** held: drawn for a scene that is gone, to be put into the one that is open */
export type Making = { busy: boolean; error: string; held: Picture | null }
let state: Making = { busy: false, error: '', held: null }, run: AbortController | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<Making>) => { state = { ...state, ...patch }; listeners.forEach((f) => f()) }
export const useMaking = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => state)
/** in the card; said at the bottom of the window when its page is not in sight */
const tell = (error: string) => { set({ error }); ui.sayFor('picture', error) }

export function cancelPicture() { run?.abort(); run = null; set({ busy: false }) }

function place(picture: Picture, there: Scene) {
  if (picture.what === 'background') { store.setBackground(there.id, imageBackground(picture.url), picture.key); return }
  const k = Math.min(there.height * .3 / picture.h, there.width * .4 / picture.w), w = picture.w * k, h = picture.h * k
  store.addImage(there.id, { id: uid(), kind: 'image', asset: picture.key, url: picture.url, name: picture.name, x: Math.round((there.width - w) / 2), y: Math.round((there.height - h) / 2), w: Math.round(w), h: Math.round(h) })
}
/** the one that waited, into the scene that is open now */
export function placeHeld() { if (state.held) { place(state.held, store.get()); set({ held: null, error: '' }) } }

/** draws one and puts it on the scene it was asked for. like: shown the cast there, to draw in the same hand */
export async function makePicture(c: ModelConfig, { model, what, words, look, like }: { model: string; what: Draw; words: string; look: Look; like: boolean }) {
  if (run || !words.trim()) return
  const control = new AbortController(), scene = store.get(), here = () => run === control
  run = control; set({ busy: true, error: '' })
  try {
    const upright = scene.height > scene.width, shown = like ? await castPicture(scene) : null
    if (!here()) return
    // asked for and not to be had: said before anything is paid for
    if (like && !shown) throw new Error(tr('没拿到台上角色的画面，等角色出现后再试，或先关掉「照着台上角色的画风」'))
    const file = await drawPicture(c, { model, what, upright, ...(shown ? { like: shown } : {}), prompt: picturePrompt(words, what, look, { like: !!shown, cast: standing(scene), upright, most: pictureService(c)?.most }) }, control.signal, { send: aiFetch, failed })
    const cut = what === 'sticker' ? await trimmed(file) : { file, clear: true }
    const picture = { ...await pictureFile(cut.file, true), what, name: [...words.trim()].slice(0, 20).join('') }, there = store.project().scenes.find((s) => s.id === scene.id)
    if (!here()) return
    if (!there) { set({ held: picture }); tell(tr('原来的镜头不在了，画好的图还留着')); return }
    place(picture, there)
    if (picture.unsaved) tell(tr(UNSAVED))
    else if (!cut.clear) tell(tr('这张没有透明底，已照样放到舞台上；不想要可以撤销'))
  } catch (e) { if (here()) tell((e as Error).message) } finally { if (here()) { run = null; set({ busy: false }) } }
}
