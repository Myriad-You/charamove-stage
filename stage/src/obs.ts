// OBS as the editor sees it (the desktop app does the talking: desktop/src/obs.ts): how the connection goes, and which of
// OBS's scenes goes with which of Stage's 镜头. Where a pair is set, switching either one switches the other.
import { useSyncExternalStore } from 'react'
import type { ObsState } from '../../protocol/src/obs'
import { stayHere } from './cut'
import { store } from './scene'

/** the app's side; undefined in a browser, and in a desktop build from before it */
export const bridge = () => typeof window === 'undefined' ? undefined : window.livlivDesktop?.obs

const PAIRS = 'livliv-stage:obs-scenes'
/** OBS's scene by Stage's scene id */
export type Pairs = Record<string, string>
export function readPairs(text: string | null): Pairs {
  let value: unknown
  try { value = JSON.parse(text ?? '') } catch { return {} }
  return value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1] && e[0] !== '__proto__').slice(-200)) : {}
}
/** the Stage scene OBS's one brings: none when the one shown goes with it already */
export const stageFor = (pairs: Pairs, obsScene: string, shown: string, scenes: readonly string[]) =>
  pairs[shown] === obsScene ? null : scenes.find((id) => pairs[id] === obsScene) ?? null
/** the OBS scene Stage's one brings: none when it is on already, or isn't in OBS now */
export const obsFor = (pairs: Pairs, shown: string, obs: Pick<ObsState, 'status' | 'scene' | 'scenes'>) =>
  obs.status === 'on' && pairs[shown] && pairs[shown] !== obs.scene && obs.scenes.includes(pairs[shown]) ? pairs[shown] : null

type State = { obs: ObsState | null; pairs: Pairs }
let state: State = { obs: null, pairs: {} }
const subs = new Set<() => void>()
const set = (change: Partial<State>) => { state = { ...state, ...change }; subs.forEach((f) => f()) }
export const useObs = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const obsState = () => state
export function pair(stageScene: string, obsScene: string) {
  const { [stageScene]: _before, ...rest } = state.pairs, pairs = obsScene ? { ...rest, [stageScene]: obsScene } : rest
  try { localStorage.setItem(PAIRS, JSON.stringify(pairs)) } catch { /* for this session */ }
  set({ pairs })
}
/** what a call answered with, unless the app has told something newer meanwhile */
export const heard = (obs: ObsState) => { if (JSON.stringify(obs) !== JSON.stringify(state.obs)) set({ obs }) }

/** from the editor's start on: how OBS goes, and the pairs kept in step */
export function watchObs() {
  const app = bridge()
  if (!app) return () => {}
  try { state = { ...state, pairs: readPairs(localStorage.getItem(PAIRS)) } } catch { /* none kept */ }
  // asked: the scene OBS was told to go to and hasn't said it is on yet: that one is no choice made in OBS
  let shown = store.get().id, told = false, asked = ''
  const offState = app.onState((obs) => {
    told = true
    const before = state.obs
    set({ obs })
    // a switch made in OBS, already on air: here it is a plain cut, never behind a curtain; as it connects, each stays
    // where it is (the app tells that it is connected first, with no scene yet, then the one OBS is on)
    if (obs.status !== 'on') asked = ''
    if (before?.status !== 'on' || !before.scene || obs.status !== 'on' || obs.scene === before.scene) return
    // the last word, whether it has a scene here or not: one still behind a curtain is not gone to any more
    if (obs.scene === asked) asked = ''; else stayHere()
    const id = stageFor(state.pairs, obs.scene, store.get().id, store.project().scenes.map((s) => s.id))
    if (id) store.switchScene(id)
  })
  const offScene = store.subscribe(() => {
    const id = store.get().id
    if (id === shown) return
    shown = id
    const name = state.obs && obsFor(state.pairs, id, state.obs)
    // turned down, it answers false
    if (name) { asked = name; void app.scene(name).catch(() => false).then((done) => { if (!done && asked === name) asked = '' }) }
  })
  app.get().then((obs) => { if (!told) set({ obs }) }, () => {})
  return () => { offState(); offScene() }
}
