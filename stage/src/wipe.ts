// 转场: a scene of a set is come to behind a curtain in the set's colours, drawn here (wipePaint.ts), never a picture of
// its own. This file has what a scene keeps of it, and its times: it closes over the picture, the scene is changed while
// all of it is covered, a moment later it goes on and out the other side (cut.ts). No page in here.

/** the colours are the set's (kitTheme.ts Palette); stickers: at most three, kept as assets, shown while it is closed;
 *  off: taken off by the streamer, kept to be put back */
export type Wipe = { wall: string; paper: string; line: string; fill1: string; fill2: string; stickers: { key: string; url: string }[]; off?: true }
export const WIPE_COLOURS = ['wall', 'paper', 'line', 'fill1', 'fill2'] as const
export const WIPE_STICKERS = 3

/** ms: closing, closed (all of the picture covered), opening */
export const CLOSE = 525, HOLD = 150, OPEN = 525, WIPE = CLOSE + HOLD + OPEN

const HEX = /^#[0-9a-f]{6}$/i
const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
/** one as saved: whole, or none; a sticker that isn't one is left out */
export function readWipe(value: unknown): Wipe | undefined {
  const v = object(value)
  if (!v || !WIPE_COLOURS.every((k) => HEX.test(String(v[k])))) return undefined
  const stickers = (Array.isArray(v.stickers) ? v.stickers : []).map(object).filter((s): s is { key: string; url: string } => !!s && typeof s.key === 'string' && !!s.key && s.key.length <= 160 && typeof s.url === 'string')
    .slice(0, WIPE_STICKERS).map(({ key, url }) => ({ key, url }))
  return { ...Object.fromEntries(WIPE_COLOURS.map((k) => [k, String(v[k]).toLowerCase()])) as Record<(typeof WIPE_COLOURS)[number], string>, stickers, ...(v.off === true ? { off: true } : {}) }
}

/** one being drawn: when it began to close (Date.now(), which the editor and its output window share), and when it opens:
 *  null until the scene has been changed behind it, however late that is */
export type Play = { id: string; wipe: Wipe; at: number; open: number | null }
/** an editor that went away with the curtain closed doesn't leave its output window covered */
const LEFT = 3000
/** how far one is (ms, 0..WIPE), as paintWipe takes it */
export function wipeTime(play: Pick<Play, 'at' | 'open'>, now: number) {
  const open = play.open ?? play.at + CLOSE + LEFT
  return now < play.at + CLOSE ? Math.max(0, now - play.at) : now < open ? CLOSE : CLOSE + HOLD + now - open
}

/** one in a recording, in seconds of the video (tape.ts). Waits are left out of a video, so it goes by the moment the
 *  scene changed (cover), not by when it began; cover is null when the take ended before that */
export type Taped = { id: string; wipe: Wipe; at: number; cover: number | null }
export function tapedTime(w: Taped, t: number) { return w.cover === null ? Math.min(CLOSE, (t - w.at) * 1000) : CLOSE + (t - w.cover) * 1000 }
