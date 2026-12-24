// Where the bar over the stage stands (StageBar.tsx): over the stage's upper edge, so the stage keeps the room; clear
// above it where there is room to spare, or where the stage is too narrow for the bar to leave its upper corners free.
import { fitted, type Insets } from '../Stage'

/** its height with the names, and the least it keeps from the top bar and from what is under it */
const HEIGHT = 56, GAP = 8
/** a stage narrower than this, on the screen, gives the bar its own room */
const NARROW = 700

/** `foot`: where it ends, for what opens under it. `covers`: whether it stands on the stage */
export function barPlace(room: { w: number; h: number }, insets: Insets, scene: { width: number; height: number; items: unknown[] }, on: boolean): { insets: Insets; top: number; foot: number; covers: boolean } {
  if (!on) return { insets, top: insets.top, foot: insets.top, covers: false }
  let at = fitted(room, insets, scene)
  const free = () => at.top - insets.top >= HEIGHT + GAP + 4
  if (!free() && (at.scale * scene.width < NARROW || !scene.items.length)) {
    // the stage keeps some room round it already: the bar takes that first
    insets = { ...insets, top: insets.top + HEIGHT + GAP * 2 - 30 }
    at = fitted(room, insets, scene)
    const top = Math.round(Math.min(at.top - GAP - HEIGHT, insets.top))
    return { insets, top, foot: top + HEIGHT, covers: false }
  }
  const top = free() ? at.top - GAP - HEIGHT : at.top + 9
  return { insets, top: Math.round(top), foot: Math.round(top) + HEIGHT, covers: !free() }
}
