import { tr } from './i18n'
// Sound effects (音效): a pad each, pressed in its card (SoundsPanel.tsx), by a hotkey or through the control API
// (control.ts `sound`, by its number). They play from the editor, as the characters' voices do, so OBS hears them, and a
// recording takes them down (tape.ts). Four come with Stage: recordings anyone may use, in
// assets/sounds with where they are from (CREDITS.md). Your own are short sound files kept in this
// browser with the project's pictures (vault.ts), on this computer only: a project file doesn't carry them. Music is
// not for here: a file is refused past MAX_SECONDS.
import { useSyncExternalStore } from 'react'
import type { Heard } from './actors'
import { ui } from './shell/ui'
import { dropAsset, getAsset, putAsset } from './vault'

export type MadeSound = 'ding' | 'drums' | 'applause' | 'fail'
/** place: its number, from 1, what a hotkey and the control API know it by: it keeps it while others come and go.
 *  made: one Stage comes with; else your own, its file kept under `id` */
export type Sound = { id: string; place: number; name: string; secs: number; made?: MadeSound }
export const MADE: readonly (Sound & { made: MadeSound })[] = [
  { id: 'ding', place: 1, name: '叮', secs: 1.2, made: 'ding' },
  { id: 'drums', place: 2, name: '鼓点', secs: 1.9, made: 'drums' },
  { id: 'applause', place: 3, name: '掌声', secs: 4.5, made: 'applause' },
  { id: 'fail', place: 4, name: '失败', secs: 4.8, made: 'fail' },
]
export const MAX_SECONDS = 30, MOST = 24
/** one longer than this is stopped by pressing it again; a shorter one starts again */
export const LONG = 2
const MAX_BYTES = 20 * 2 ** 20, NAME = 24
const KEY = 'livliv-stage:sounds'
export const soundName = (s: Sound) => s.made ? tr(s.name) : s.name
/** the sound with that number, by the name it goes by */
export const nameAt = (place: number) => { const s = state.list.find((one) => one.place === place); return s ? soundName(s) : null }

type Saved = { list: Sound[]; volume: number }
type State = Saved & { playing: readonly string[]; error: string }

const byPlace = (list: Sound[]) => list.sort((a, b) => a.place - b.place)
/** `sound` put among the others at its number, or at the first one free */
function placed(list: readonly Sound[], sound: Sound) {
  const used = new Set(list.map((s) => s.place))
  let place = sound.place
  if (!(Number.isInteger(place) && place >= 1 && place <= MOST) || used.has(place)) for (place = 1; used.has(place);) place++
  return byPlace([...list, { ...sound, place }])
}

/** what was saved, made whole: the ones Stage knows, your own with a name; nothing saved: the four */
export function readSounds(value: unknown): Saved {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Saved>
  let list: Sound[] = Array.isArray(v.list) ? [] : [...MADE]
  if (Array.isArray(v.list)) for (const s of v.list as unknown[]) {
    const { id, place, name, secs, made } = (s && typeof s === 'object' ? s : {}) as Partial<Sound>
    if (list.length >= MOST || typeof id !== 'string' || !id || list.some((one) => one.id === id)) continue
    const known = made && MADE.find((m) => m.id === id), at = typeof place === 'number' ? place : 0
    if (known) list = placed(list, { ...known, place: at })
    else if (!made && typeof name === 'string' && name && typeof secs === 'number' && secs > 0) list = placed(list, { id, place: at, name: name.slice(0, NAME), secs })
  }
  return { list, volume: typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.max(0, Math.min(1, v.volume)) : .7 }
}
function restore() { try { return readSounds(JSON.parse(localStorage.getItem(KEY) || 'null')) } catch { return readSounds(null) } }

let state: State = { ...restore(), playing: [], error: '' }
const listeners = new Set<() => void>()
export const sounds = () => state
export const useSounds = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, sounds)
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((f) => f()) }
/** as saved by the tab that was editing until now (TabGate.tsx) */
export const reloadSounds = () => set(restore())
function save(patch: Partial<Saved>) {
  set(patch)
  try { localStorage.setItem(KEY, JSON.stringify({ list: state.list, volume: state.volume })) } catch { set({ error: tr('没能保存，关掉以后就没有了') }) }
}

const ears = new Set<(h: Heard) => void>()
/** each sound as it starts, and first those already going; its stop, when it is stopped before its end, and its volume go
 *  on being written to the same record */
export function onSound(f: (h: Heard) => void) {
  for (const { heard } of on.values()) if (heard) f(heard)
  ears.add(f)
  return () => { ears.delete(f) }
}

/** built with their hash in the name, so a new recording is never the old one kept by a browser */
const FILES: Record<MadeSound, string> = {
  ding: new URL('./assets/sounds/ding.mp3', import.meta.url).href,
  drums: new URL('./assets/sounds/drums.mp3', import.meta.url).href,
  applause: new URL('./assets/sounds/applause.mp3', import.meta.url).href,
  fail: new URL('./assets/sounds/fail.mp3', import.meta.url).href,
}
const made = new Map<MadeSound, Promise<Blob>>()
/** fetched once; one that failed is asked for again the next time */
function madeFile(id: MadeSound) {
  let file = made.get(id)
  if (!file) {
    made.set(id, file = fetch(FILES[id], { signal: AbortSignal.timeout(15_000) }).then((r) => {
      // a server without the file may answer with the page
      if (!r.ok || /html/.test(r.headers.get('content-type') ?? '')) throw new Error(`No sound file (${r.status})`)
      return r.blob()
    }))
    file.catch(() => made.delete(id))
  }
  return file
}
/** the card is open: the ones that come with Stage are here before they are pressed */
export const readySounds = () => { for (const s of state.list) if (s.made) madeFile(s.made).catch(() => {}) }
/** null: the file is gone */
const fileOf = async (sound: Sound): Promise<Blob | null> => sound.made ? madeFile(sound.made) : (await getAsset(sound.id))?.blob ?? null

type On = { audio: HTMLAudioElement; heard: Heard | null; end(): void }
const on = new Map<string, On>()
/** a sound pressed: it plays from its start; one of its own still going stops instead (a short one starts again) */
export async function playSound(sound: Sound) {
  const going = on.get(sound.id)
  if (going?.heard) going.heard.stop = performance.now()
  going?.end()
  if (going && sound.secs > LONG) return
  const audio = new Audio(), one: On = { audio, heard: null, end }
  let url = ''
  function end() {
    if (on.get(sound.id) === one) { on.delete(sound.id); set({ playing: [...on.keys()] }) }
    audio.onended = audio.onerror = null; audio.pause()
    if (url) URL.revokeObjectURL(url)
  }
  /** said in the card, or over the stage when a hotkey or the API asked with the card closed */
  const fail = (error: string) => { if (on.get(sound.id) !== one) return; end(); set({ error }); if (ui.get().pop !== 'sounds') ui.say(error, 7000) }
  const broken = () => fail(tr('「{0}」放不出来', soundName(sound)))
  on.set(sound.id, one); set({ playing: [...on.keys()], error: '' })
  try {
    const blob = await fileOf(sound)
    if (on.get(sound.id) !== one) return
    if (!blob) return fail(tr('找不到「{0}」的声音文件，请重新添加', soundName(sound)))
    audio.src = url = URL.createObjectURL(blob); audio.volume = state.volume; audio.onended = end; audio.onerror = broken
    await audio.play()
    if (on.get(sound.id) !== one) return
    const at = performance.now()
    one.heard = { who: 'sound', blob, start: at, stop: null, through: true, gain: [{ at, value: audio.volume }] }
    ears.forEach((f) => f(one.heard!))
  } catch (error) { console.warn('A sound did not play', error); broken() }
}
/** by its number (a hotkey, the control API): false when there is none */
export function playAt(place: number) {
  const sound = state.list.find((s) => s.place === place)
  if (sound) void playSound(sound)
  return !!sound
}

export function setVolume(volume: number) {
  const at = performance.now()
  for (const { audio, heard } of on.values()) { audio.volume = volume; heard?.gain.push({ at, value: volume }) }
  save({ volume })
}

/** why this file can't be one, or null once it is */
async function addSound(file: File): Promise<string | null> {
  if (state.list.length >= MOST) return tr('最多放 {0} 个音效', MOST)
  if (file.size > MAX_BYTES) return tr('这个文件太大了，请选小于 20 MB 的')
  let secs = 0
  try { secs = (await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(await file.arrayBuffer())).duration } catch { return tr('这个文件读不出声音，请换一个（MP3、WAV、M4A 等）') }
  if (secs > MAX_SECONDS) return tr('音效最长 {0} 秒，这个有 {1} 秒', MAX_SECONDS, Math.ceil(secs))
  const id = crypto.randomUUID(), name = file.name.replace(/\.[^.]*$/, '').trim().slice(0, NAME) || tr('音效')
  try { await putAsset({ key: id, name: file.name, blob: file }) } catch (error) { console.warn('A sound was not kept', error); return tr('没能保存，关掉以后就没有了') }
  save({ list: placed(state.list, { id, place: 0, name, secs: Math.max(.01, secs) }) })
  return null
}
/** sound files of your own, each at the first number free; what is wrong with those refused is said, a line each */
export async function addSounds(files: readonly File[]) {
  set({ error: '' })
  for (const file of files) {
    const wrong = await addSound(file)
    if (wrong) set({ error: [state.error, files.length > 1 ? `${file.name}：${wrong}` : wrong].filter(Boolean).join('\n') })
  }
}
export function renameSound(id: string, name: string) { if (name.trim()) save({ list: state.list.map((s) => s.id === id && !s.made ? { ...s, name: name.trim().slice(0, NAME) } : s) }) }
export function removeSound(id: string) {
  const sound = state.list.find((s) => s.id === id), going = on.get(id)
  if (!sound) return
  if (going?.heard) going.heard.stop = performance.now()
  going?.end()
  set({ error: '' }); save({ list: state.list.filter((s) => s.id !== id) })
  if (!sound.made) void dropAsset(id).catch((error: unknown) => console.warn('A removed sound was not deleted', error))
}
/** the ones Stage comes with that were taken out, as many as there is room for; put back at their own numbers if still free */
export const missingMade = (list: readonly Sound[]) => MADE.filter((m) => !list.some((s) => s.id === m.id)).slice(0, MOST - list.length)
export function restoreMade() { save({ list: missingMade(state.list).reduce<Sound[]>(placed, [...state.list]) }) }
