// How finely and how often the characters are drawn. Their size in pixels is the graphics card's work; working out the
// shape of each one, every frame, is the processor's, and by far the most of what the stage costs: a character drawn
// half as often costs half.
import { useSyncExternalStore } from 'react'
export type Quality = 'eco' | 'standard' | 'sharp'
export const QUALITIES: { id: Quality; label: string; ratio: number; fps?: number }[] = [{ id: 'eco', label: '省电（角色 30 帧）', ratio: 1, fps: 30 }, { id: 'standard', label: '标准', ratio: 1.5 }, { id: 'sharp', label: '清晰', ratio: 2 }]
const KEY = 'livliv-stage:quality'
const valid = (v: unknown): v is Quality => QUALITIES.some((q) => q.id === v)
function read(): Quality { try { const v = localStorage.getItem(KEY); return valid(v) ? v : 'standard' } catch { return 'standard' } }
let quality = read()
const listeners = new Set<() => void>()
export const onQuality = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const getQuality = () => quality
export const pixelRatio = () => QUALITIES.find((q) => q.id === quality)!.ratio

/** the least a player draws (its own floor): a hidden character still listens, blinks and tells a friend its pose */
export const HIDDEN_FPS = 16
/** as near `fps` as whole frames of the screen come (not much under it), so all are shown equally long: for 60, a
 *  screen of 120 Hz gives 60, of 144 72, of 165 55; one of 100 or less gives every frame (Infinity). Fewer than 60 are
 *  asked for by name, and kept to on a screen that is slow, or was only busy when looked at */
function even(fps: number, hz: number) {
  const each = Math.floor(hz / (fps * .915))
  return each > 1 ? hz / each : fps < 60 ? fps : Infinity
}
/** most frames a second for a character: about 60, as streams and recordings show no more */
export function frameRate({ hidden, fps = 60, making, unseen, hz }: { hidden: boolean; fps?: number; making: boolean; unseen?: boolean; hz: number }) {
  return hidden || making || unseen ? HIDDEN_FPS : even(fps, hz)
}
let hz = 60, making = false, unseen = false
export const characterRate = (hidden: boolean) => frameRate({ hidden, fps: QUALITIES.find((q) => q.id === quality)!.fps, making, unseen, hz })
/** a character hidden for a while (Actor.size) is drawn on next to nothing: at its full size its canvas takes tens of
 *  megabytes of the graphics card's memory for a picture no one sees */
export const characterRatio = (small: boolean) => small ? .02 : pixelRatio()
/** the window is minimised, and nothing shows or keeps what is on the stage (outOfSight.ts) */
export function outOfSight(on: boolean) { if (unseen !== on) { unseen = on; listeners.forEach((listener) => listener()) } }
/** a video is being made and nothing is on air: the stage's characters would take twice what the video's do, and it
 *  would be made half as fast */
export function makingVideo(on: boolean) { if (making !== on) { making = on; listeners.forEach((listener) => listener()) } }

const SCREENS = [60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 280, 300, 360]
/** the screen's frames a second, from the times between animation frames: a busy page misses some, and the clock may be
 *  coarse, so each time is counted as the whole frames it held */
export function refreshRate(times: number[]) {
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((gap) => gap > 1)
  if (!gaps.length) return 60
  const one = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 4)]
  const rate = 1000 * gaps.reduce((n, gap) => n + Math.max(1, Math.round(gap / one)), 0) / gaps.reduce((sum, gap) => sum + gap, 0)
  return SCREENS.find((known) => Math.abs(known - rate) < known * .02) ?? rate
}
/** looks at the screen now, and again whenever the window is come back to: moved to another screen, it keeps to the one
 *  before until then (App mounts it once) */
export function watchScreen() {
  let frame = 0
  const look = () => {
    cancelAnimationFrame(frame)
    const times: number[] = [], next = (t: number) => {
      times.push(t)
      if (times.length < 40) { frame = requestAnimationFrame(next); return }
      const now = refreshRate(times)
      if (Math.abs(now - hz) > 1) { hz = now; listeners.forEach((listener) => listener()) }
    }
    frame = requestAnimationFrame(next)
  }
  look(); addEventListener('focus', look)
  return () => { cancelAnimationFrame(frame); removeEventListener('focus', look) }
}
export const useQuality = () => useSyncExternalStore(onQuality, getQuality)
export function setQuality(value: Quality) {
  if (!valid(value) || quality === value) return
  try { localStorage.setItem(KEY, value) } catch { /* Session-only preference when persistence is unavailable. */ }
  quality = value; listeners.forEach((listener) => listener())
}
export function resetQuality() {
  localStorage.removeItem(KEY)
  quality = 'standard'; listeners.forEach((listener) => listener())
}
if (typeof window !== 'undefined') addEventListener('storage', (event) => { if (event.key === KEY && (event.newValue === null || valid(event.newValue))) { quality = event.newValue ?? 'standard'; listeners.forEach((listener) => listener()) } })
