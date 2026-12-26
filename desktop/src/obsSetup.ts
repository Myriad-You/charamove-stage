// Stage put into OBS: a scene of its own with the output window in it and the characters' sound. Only what is Stage's is
// made or changed there: its sources carry a mark in their settings (OBS keeps settings it doesn't know), so doing it
// again finds them, even renamed, and adds nothing. The scene on air is left as it is.
// OBS's lists of windows and applications are never asked for: seen with OBS 33.0.3 on macOS, that crashes OBS when an
// application has no name.
import type { ObsSetup } from '#protocol/obs'

export type Json = Record<string, unknown>
/** one request to OBS; throws ObsError when it says no */
export type Ask = (request: string, data?: Json) => Promise<Json>
export class ObsError extends Error { constructor(readonly code: number) { super('OBS ' + code) } }
const NOT_FOUND = 600, EXISTS = 601

/** Stage's output window, as the system names it. id: macOS's window number; title, exe: Windows's */
export type OutputWindow = { id: number; title: string; exe: string }
const MARK = 'livliv_stage'
type Role = 'picture' | 'sound'

/** Windows: OBS names a window by title, class and program, its own separators escaped */
const windowName = ({ title, exe }: OutputWindow) => [title, 'Chrome_WidgetWin_1', exe].map((part) => part.replaceAll('#', '#22').replaceAll(':', '#3A')).join(':')
const BY_TITLE = 1
/** how each system's OBS captures the window, and a program's sound; a source without `sound` brings it itself.
 *  looked: macOS's source finds a window only among those it saw when it was made or its properties were last read
 *  (obs-studio, mac-sck-video-capture.m). Asking for this harmless list of them, three kinds of capture, has it look again */
export const KINDS: Record<string, { picture: string; sound?: string; settings(window: OutputWindow): Json; looked?: string }> = {
  // type 1: one window; its program's sound comes with it
  darwin: { picture: 'screen_capture', settings: ({ id }) => ({ type: 1, window: id, show_cursor: false }), looked: 'type' },
  // by title: the editor's window is the same program
  win32: { picture: 'window_capture', sound: 'wasapi_process_output_capture', settings: (window) => ({ window: windowName(window), priority: BY_TITLE, cursor: false }) },
}

const list = (value: unknown) => (Array.isArray(value) ? value : []) as Json[]
const refused = (code: number) => (error: unknown) => { if (error instanceof ObsError && error.code === code) return null; throw error }

/** Stage's source of this role, by its name in OBS, or null */
async function find(ask: Ask, kind: string, role: Role): Promise<string | null> {
  for (const { inputName } of list((await ask('GetInputList', { inputKind: kind })).inputs)) {
    const got = await ask('GetInputSettings', { inputName }).catch(refused(NOT_FOUND))
    if ((got?.inputSettings as Json | undefined)?.[MARK] === role) return String(inputName)
  }
  return null
}
const inScene = async (ask: Ask, sceneName: string, sourceName: string) => !!(await ask('GetSceneItemId', { sceneName, sourceName }).catch(refused(NOT_FOUND)))
/** makes it under the first name free: scenes and sources share theirs */
async function make(name: string, create: (name: string) => Promise<Json>): Promise<{ name: string; made: Json }> {
  for (let n = 1; ; n++) {
    const tried = n === 1 ? name : `${name} ${n}`, made = await create(tried).catch(refused(EXISTS))
    if (made) return { name: tried, made }
    if (n === 20) throw new ObsError(EXISTS)
  }
}

/** the scene Stage made, if it is still there: the one of its name with its picture in it */
export async function ownScene(ask: Ask, name: string, platform: string, scenes: string[]): Promise<string | null> {
  const kind = KINDS[platform]?.picture, picture = kind ? await find(ask, kind, 'picture') : null
  if (picture) for (const scene of scenes) if (named(scene, name) && await inScene(ask, scene, picture)) return scene
  return null
}
const named = (scene: string, name: string) => scene === name || (scene.startsWith(name + ' ') && /^\d+$/.test(scene.slice(name.length + 1)))

export async function setUpObs(ask: Ask, name: string, platform: string, window: OutputWindow): Promise<ObsSetup> {
  const kinds = new Set((await ask('GetInputKindList')).inputKinds as string[]), how = KINDS[platform]
  if (!how || !kinds.has(how.picture)) return { ok: false, why: 'unsupported' }
  const scenes = list((await ask('GetSceneList')).scenes).map((s) => String(s.sceneName))
  let picture = await find(ask, how.picture, 'picture'), scene: string | null = null
  if (picture) for (const s of scenes) if (named(s, name) && await inScene(ask, s, picture)) { scene = s; break }
  // one left empty by a setup that was cut short
  if (!scene && scenes.includes(name) && !list((await ask('GetSceneItemList', { sceneName: name })).sceneItems).length) scene = name
  scene ??= (await make(name, (sceneName) => ask('CreateScene', { sceneName }))).name

  const settings = (role: Role) => ({ ...how.settings(window), [MARK]: role })
  /** put in the scene, made or found elsewhere; the id of its new place there, null when it had one */
  async function place(role: Role, kind: string, label: string, existing: string | null) {
    if (existing) {
      await show(ask, how, existing, settings(role))
      if (await inScene(ask, scene!, existing)) return { source: existing, item: null }
      return { source: existing, item: (await ask('CreateSceneItem', { sceneName: scene, sourceName: existing })).sceneItemId }
    }
    const { name: source, made } = await make(`${name} ${label}`, (inputName) => ask('CreateInput', { sceneName: scene, inputName, inputKind: kind, inputSettings: settings(role) }))
    return { source, item: made.sceneItemId }
  }
  const put = await place('picture', how.picture, 'Window', picture); picture = put.source
  if (put.item !== null) {
    // the whole canvas, whatever its size and the window's
    const { baseWidth, baseHeight } = await ask('GetVideoSettings')
    await ask('SetSceneItemTransform', { sceneName: scene, sceneItemId: put.item, sceneItemTransform: { positionX: 0, positionY: 0, alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0, boundsWidth: baseWidth, boundsHeight: baseHeight } })
  }

  // a source without sound has no volume to ask for (macOS 12's window capture)
  if (!how.sound) return { ok: true, scene, sound: await ask('GetInputVolume', { inputName: picture }).then(() => 'with' as const, () => 'manual' as const) }
  const sound = await find(ask, how.sound, 'sound')
  if (!sound && await wholeComputer(ask)) return { ok: true, scene, sound: 'already' }
  if (!kinds.has(how.sound)) return { ok: true, scene, sound: 'manual' }
  await place('sound', how.sound, 'Sound', sound)
  return { ok: true, scene, sound: 'made' }
}
/** OBS takes the whole computer's sound already (桌面音频, on by default on Windows), and it isn't muted */
async function wholeComputer(ask: Ask) {
  const special = await ask('GetSpecialInputs')
  for (const inputName of [special.desktop1, special.desktop2]) {
    if (typeof inputName === 'string' && (await ask('GetInputMute', { inputName }).catch(refused(NOT_FOUND)))?.inputMuted === false) return true
  }
  return false
}

/** a source already there shows this window from now on */
async function show(ask: Ask, how: (typeof KINDS)[string], inputName: string, inputSettings: Json) {
  if (how.looked) await ask('GetInputPropertiesListPropertyItems', { inputName, propertyName: how.looked })
  await ask('SetInputSettings', { inputName, inputSettings })
}

/** another output window opened: Stage's sources follow it; whether there were any */
export async function followWindow(ask: Ask, platform: string, window: OutputWindow) {
  const how = KINDS[platform]
  if (!how) return
  for (const [role, kind] of [['picture', how.picture], ['sound', how.sound]] as const) {
    const inputName = kind && await find(ask, kind, role)
    if (inputName) await show(ask, how, inputName, how.settings(window))
  }
}
