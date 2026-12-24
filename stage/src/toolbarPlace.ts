// Where the toolbar of what is selected stands (Stage.tsx): above it, or under it when there is no room above, and
// always where it can be seen and pressed, however far the thing itself reaches beyond that.

/** its height, and what it keeps from the edge of what can be seen */
const HIGH = 38, GAP = 6
/** a character's name stands this far up from the stage's foot */
const FOOT = 44
/** the bar over the stage: about half as wide as this at rest */
const BAR_HALF = 270

type Box = { x: number; y: number; w: number; h: number }

/** `item`: what is selected, `stage`: its size, `view`: what of it can be seen, all on the stage's own corner and in
 *  the screen's pixels. `half`: half the toolbar's width at most. `bar`: where the bar over the stage ends.
 *  The answer is the middle of its upper edge */
export function toolbarPlace(item: Box, stage: { w: number; h: number }, view: Box, half: number, bar: number): { x: number; y: number } {
  const within = (at: number, from: number, to: number) => from > to ? (from + to) / 2 : Math.max(from, Math.min(to, at))
  const x = within(within(item.x + item.w / 2, half, stage.w - half), view.x + half, view.x + view.w - half)
  const beside = Math.abs(x - view.x - view.w / 2) >= BAR_HALF + half
  const top = Math.max(view.y, beside ? -Infinity : bar) + GAP, foot = view.y + view.h
  let y = item.y > 52 ? Math.min(stage.h, item.y) - 10 - HIGH : Math.max(0, item.y + item.h) + 34
  if (item.y <= 52 && y + HIGH > foot) y = Math.min(stage.h, foot) - FOOT - HIGH
  return { x, y: Math.max(top, Math.min(foot - GAP - HIGH, y)) }
}
