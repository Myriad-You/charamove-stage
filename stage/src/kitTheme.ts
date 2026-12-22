// 一句话生成整套 (KitMaker.tsx): the streamer's one line made, by their own text model, into what the whole set is
// drawn and written from — the place, the large things in it (each its own picture, so the streamer can move it), a quiet
// view in it and what stands there, a palette, six small things of it, three for the gift alerts, and the words on the screens. The answer is data: each part is used only if it is what was asked for, the rest taken from the pastel set.
import { contrast, readLook, words as cut, type Look } from './widgets'

export type Palette = { wall: string; paper: string; line: string; fill1: string; fill2: string; ink: string; accent: string }
export const PALETTE_KEYS = ['wall', 'paper', 'line', 'fill1', 'fill2', 'ink', 'accent'] as const
export type KitWords = { start: string; startSub: string; break: string; breakSub: string; end: string; endSub: string; thanks: string; done: string; game: string; cover: string }
export const WORD_KEYS = ['start', 'startSub', 'break', 'breakSub', 'end', 'endSub', 'thanks', 'done', 'game', 'cover'] as const
/** all but the words in English, for the image model. wall, floor: the place's large things, the largest of each first;
 *  waitView: the quiet view with all that is in it, bareView: what is left of it with nothing in front; hang: what hangs
 *  down at both its sides, sill: what stands along its bottom; gifts: a small one, a big one, a keepsake for a
 *  membership. words: in the streamer's language */
export type Theme = { place: string; wall: string[]; floor: string[]; waitView: string; bareView: string; hang: string; sill: string[]; palette: Palette; stickers: string[]; gifts: string[]; words: KitWords }

/** the set of the 粉彩 look: what a plan falls back on, part by part */
export const PASTEL: Palette = { wall: '#f3eefa', paper: '#fcfafe', line: '#8a5fab', fill1: '#fcdbef', fill2: '#d1bce9', ink: '#4a3a66', accent: '#b03c78' }
export const pastelTheme = (words: KitWords): Theme => ({
  place: 'a small bedroom in soft pastel colours: a window with tied curtains, the end of a bed with a plush sheep, a low stool with books and a mug',
  wall: ['a wide window with a scalloped valance and tied curtains, a vase of tulips on its sill', 'a wall shelf with a row of books, a small round clock and a trailing plant', 'a garland of small paper stars and bows'],
  floor: ['a whole bed seen from its side, with a blanket, a star cushion and a plush sheep', 'a low round table with two books, a mug and tulips on it', 'a round woven basket with balls of yarn and a folded blanket'],
  waitView: 'the window seen close: tied curtains at the sides, a plain evening sky, a vase of tulips and the plush sheep asleep on the sill',
  bareView: 'a plain pale evening sky with a few soft clouds low down, and the white window sill along the bottom', hang: 'a long curtain tied with a ribbon bow',
  sill: ['a vase with two tulips', 'the plush sheep asleep on a star cushion', 'a stack of two books with a mug on top'],
  palette: PASTEL, stickers: ['a stack of two books with a mug on top', 'two tulips tied with a ribbon', 'a big soft ribbon bow', 'a rounded star on a thin cord', 'a plush sheep asleep', 'an envelope with a heart seal'],
  gifts: ['a small envelope with a heart on it', 'a round-lidded present box with a big ribbon bow', 'an old-fashioned key hanging on a ribbon'], words,
})

/** the group (scene.ts) of a bar and the line on it */
export const BAR = 'bar'

/** a model draws whatever is named: anyone written into the place would be drawn into the empty middle */
export const PEOPLE = /\b(?:people|persons?|characters?|girls?|boys?|m[ae]n|wom[ae]n|child(?:ren)?|kids?|streamers?|vtubers?|avatars?|humans?|someone|somebody|nobody|figures?)(?:'s)?\b/gi

export const themePrompt = (language: string) => `You plan one matching set of graphics for a live stream from the streamer's one line. Answer with one JSON object and nothing else:
{"place":"","wall":["","",""],"floor":["","",""],"waitView":"","bareView":"","hang":"","sill":["","",""],"palette":{"wall":"#rrggbb","paper":"#rrggbb","line":"#rrggbb","fill1":"#rrggbb","fill2":"#rrggbb","ink":"#rrggbb","accent":"#rrggbb"},"stickers":["","","","","",""],"gifts":["","",""],"words":{"start":"","startSub":"","break":"","breakSub":"","end":"","endSub":"","thanks":"","done":"","game":"","cover":""}}
place, in English: the one indoor place the stream is set in, as plain words naming it and the few things in it it is known by, at most 30 words.
wall, in English: three large things on the wall of this place, at most 16 words each, each with the small things on it that make it lived in: first the widest (like a window with curtains and a plant), then one lesser (like a shelf with what stands on it), last something light strung or hung up (like a garland).
floor, in English: three large things standing on its floor, told the same way: first the largest (like a sofa with cushions), then two lesser (like a small table with books and a mug, a basket).
waitView, in English: one quiet close view inside the same place (a window, a shelf, a sill), at most 25 words.
bareView, in English: the same view with nothing in front, only what is behind and the ledge along the bottom, at most 20 words.
hang, in English: one long thing that hangs down from above at both sides of that view (like a tied curtain), a few words.
sill, in English: three small things that stand along the bottom of that view, a few words each.
stickers, in English: six other small things that belong to this place, a few words each; the first two can stand on a desk top, the next two hang from a cord or are pinned to a wall.
gifts, in English: three other things of this place, a few words each, each with a clear outline of its own: first something small and light (like an envelope with a heart), then something big and festive (like a present box with a big ribbon), last a keepsake (like a key on a ribbon).
Write only places and things: no people, characters or faces of anyone, no writing or signs, no lamps or glow.
palette: wall the main wall, paper the lightest colour (panels are filled with it), line the outlines, fill1 and fill2 two soft colours of the place, ink the words (dark, easy to read on paper), accent names and numbers. The set stays behind the streamer and never draws the eye from them: wall, paper, fill1 and fill2 pale or muted and close to each other, no bright or strong colour in any of them; line a muted middle tone; accent the only stronger one.
words, in ${language}, plain and short, no emoji: start is the title before the stream starts and startSub a line under it; break and breakSub while the streamer is away; end and endSub when the stream is over; thanks the headline when a viewer sends a gift, containing {name}; done replaces the countdown when it reaches zero; game is the line on the bar under the game while the streamer plays, what today's play is (like "up to level three, then bed"); cover is the title on the cover picture of the stream, a few words that say what it is (like "Game night"). Titles at most 8 characters in Chinese or Japanese, 16 in English; the other lines at most 16, 32 in English.`

const HEX = /^#[0-9a-f]{6}$/i
const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
/** English for the image model: one line, no one in it */
const english = (value: unknown, most: number, other: string) => {
  const text = cut(value, most * 2, '').replace(PEOPLE, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim()
  return text.length > 3 ? [...text].slice(0, most).join('') : other
}
/** a colour mixed toward another, k of the way */
export function mix(a: string, b: string, k: number) {
  const n = parseInt(a.slice(1), 16), m = parseInt(b.slice(1), 16), c = (s: number) => Math.round((n >> s & 255) * (1 - k) + (m >> s & 255) * k)
  return '#' + ((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')
}
/** how strong a colour may be (chroma in OKLCH), by what it is for: the set is behind someone. What the pastel set has is
 *  about the most */
const MOST: Record<keyof Palette, number> = { wall: .04, paper: .02, line: .13, fill1: .055, fill2: .075, ink: .09, accent: .18 }
const toLinear = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, toByte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)))
/** the colour, as light and of the same hue, no stronger than `most` */
export function quiet(hex: string, most: number) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [16, 8, 0].map((s) => toLinear((n >> s & 255) / 255))
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s, C = Math.hypot(A, B)
  if (C <= most) return hex
  const x = A * most / C, y = B * most / C, l3 = (L + .3963377774 * x + .2158037573 * y) ** 3, m3 = (L - .1055613458 * x - .0638541728 * y) ** 3, s3 = (L - .0894841775 * x - 1.291485548 * y) ** 3
  return '#' + [4.0767416621 * l3 - 3.3077115913 * m3 + .2309699292 * s3, -1.2684380046 * l3 + 2.6097574011 * m3 - .3413193965 * s3, -.0041960863 * l3 - .7034186147 * m3 + 1.707614701 * s3].map((v) => toByte(v).toString(16).padStart(2, '0')).join('')
}
/** as near the colour as can be read on `on`: darkened a step at a time (lightened on a dark paper) */
const readable = (colour: string, on: string, least: number) => {
  const to = contrast('#000000', on) >= contrast('#ffffff', on) ? '#000000' : '#ffffff'
  for (let step = 0; step <= 10; step++) { const c = mix(colour, to, step / 10); if (contrast(c, on) >= least) return c }
  return to
}

/** the answer read: the first JSON object in it, or null; what is missing or off is the fallback's */
export function readTheme(answer: string, fallback: Theme): Theme | null {
  const from = answer.indexOf('{'), to = answer.lastIndexOf('}')
  let value: Record<string, unknown>
  try { value = object(JSON.parse(answer.slice(from, to + 1))) } catch { return null }
  if (!Object.keys(value).length) return null
  const p = object(value.palette), w = object(value.words)
  const palette = Object.fromEntries(PALETTE_KEYS.map((k) => [k, HEX.test(String(p[k])) ? quiet(String(p[k]).toLowerCase(), MOST[k]) : fallback.palette[k]])) as Palette
  palette.ink = readable(palette.ink, palette.paper, 4.5)
  palette.accent = readable(palette.accent, palette.paper, 3)
  // the titles are words in the paper's colour, outlined in it
  palette.line = readable(palette.line, palette.paper, 3)
  const stickers = (Array.isArray(value.stickers) ? value.stickers : []).filter((s): s is string => typeof s === 'string' && !s.match(PEOPLE))
    .map((s) => english(s, 60, '')).filter(Boolean).slice(0, 6)
  // each by its place: the second gift is the big one, whatever the first was
  const placed = (key: 'wall' | 'floor' | 'sill' | 'gifts', most: number) => fallback[key].map((other, i) => { const s = Array.isArray(value[key]) ? value[key][i] : null; return typeof s === 'string' && !s.match(PEOPLE) ? english(s, most, other) : other })
  // titles a glance can take in; the lines under them a little longer. Counted in characters, as the prompt asks
  const said = Object.fromEntries(WORD_KEYS.map((k) => [k, cut(w[k], /Sub$|thanks|game/.test(k) ? 32 : 16, fallback.words[k])])) as KitWords
  if (!said.thanks.includes('{name}')) said.thanks = fallback.words.thanks
  return { place: english(value.place, 240, fallback.place), wall: placed('wall', 130), floor: placed('floor', 130), waitView: english(value.waitView, 200, fallback.waitView), bareView: english(value.bareView, 160, fallback.bareView),
    hang: english(value.hang, 60, fallback.hang), sill: placed('sill', 60), palette, stickers: stickers.length ? stickers : fallback.stickers, gifts: placed('gifts', 60), words: said }
}

/** the 直播素材's look for a set in these colours: the scalloped frame, the paper on the boxes, the chat on a
 *  fill1 half paper: the largest patch of one colour on the stage, so a pale one */
export const kitLook = (p: Palette): Look => readLook({ bg: p.paper, alpha: 1, ink: p.ink, accent: p.accent, line: p.line, radius: 20, font: 'round', shape: 'box', deco: 'none', frame: 'scallop', paper: p.paper, panel: mix(p.fill1, p.paper, .55) })
