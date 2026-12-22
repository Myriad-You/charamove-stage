// What the image model is asked for in 一句话生成整套 (kitTheme.ts has what they are drawn from): one backdrop that sets
// the tone, then, after it, the same place empty and its large things on a sheet, a quiet view empty and what stands in
// it on another, a sheet of stickers and one of gifts. (From a model that can't leave a background out, only a whole quiet picture.) Each line is here because a picture without
// it came out worse: the drawing told as numbers (line colour and width, one flat colour a surface, each colour's share
// of the picture), not as moods ("cosy", "glowing" bring yellow light and clutter); no light source, so no glow; and
// what is left empty told as what is there ("only bare wall"), for whatever is named, a person too, gets drawn.
import { colourName } from './picturePrompt'
import type { Palette, Theme } from './kitTheme'

/** a colour as a word and its code: a code alone can come out as writing, a word alone as another shade */
const named = (hex: string) => `${colourName(hex)} ${hex}`
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six']

/** how every picture of the set is drawn; areas: how much of it each colour covers (not for stickers) */
export function kitStyle(p: Palette, areas: boolean, short = false) {
  return ['How it is drawn: flat colour drawing in the taste of a Japanese stationery sheet, by hand.',
    `Line: ${named(p.line)}, never darker. Outer contours 2.5 px, inner lines 1 px; lines thin out and break at folds and where two forms meet.`,
    'Fill: one flat matte colour per surface.' + (short ? '' : ' Cloth has two or three folds as hard-edged shapes one step darker, starting from a pinch point. Plush has a broken, softly tufted outline.'),
    'Light: even overcast day, no source in the picture. Whites lean to blue.',
    ...(areas ? [`Colour by area: ${named(p.wall)} 45 %, ${named(p.paper)} 20 %, ${named(p.fill2)} 25 %, ${named(p.fill1)} 10 %.`] : []),
    ...(short ? [] : ['All of it is quiet: pale and muted, neighbours close to each other in tone, nothing bright, strong or dark in large areas.']),
    'Every object is whole, correctly built and recognisable. No writing.'].join('\n')
}
/** the set's colours for what is drawn after the backdrop with things of its own: the picture alone lets others in */
const only = (p: Palette) => `Its colours are these and pale or muted neighbours of them: ${named(p.wall)}, ${named(p.paper)}, ${named(p.fill1)}, ${named(p.fill2)}.\n`
/** said when the model is shown the picked backdrop */
export const KIT_REF = 'The attached picture is one finished screen of a set of live-stream graphics. Draw another piece of the same set, by the same hand on the same day: the same line colour, the same flat colours, the same shapes for everything that is in both.\n\n'

/** within `most` characters: the full style first, then the short one, then the place told in fewer words */
function fit(theme: Theme, body: (t: Theme, short: boolean) => string, most?: number) {
  const full = body(theme, false)
  if (!most || full.length <= most) return full
  let room = Infinity, prompt = body(theme, true)
  const clip = (s: string) => [...s].slice(0, room).join('')
  while (prompt.length > most && room > 20) { room = Math.max(20, Math.min(room, theme.place.length) - (prompt.length - most) - 8); prompt = body({ ...theme, place: clip(theme.place), waitView: clip(theme.waitView) }, true) }
  return prompt.slice(0, most)
}

/** the backdrop the set is drawn after (no picture to go by): the left third left for viewers' lines, the middle for
 *  whoever stands there, all the place's things in one corner on the right. Upright, a desk stands across the bottom
 *  quarter and whoever is there takes most of the width: the things rise beside the head, and the wall over it is left */
export const setPrompt = (theme: Theme, most?: number, upright = false) => fit(theme, ({ place, palette }, short) => upright ? `A backdrop for a live stream, tall 9:16: ${place}. Seen straight on at eye level.
${short ? 'The top third is plain bare wall. Below it the left and the middle hold only bare wall and floor. On the right the place\'s things rise in one lived-in corner, large, overlapping, most cut by the right edge.' : `The top third, from side to side, is plain bare wall with nothing on it: something is put over it later.
Below it the left and the middle hold only bare wall, skirting board and floor; the floor is the bottom quarter.
The things this place is known by are all on the right, one lived-in corner from a third of the way down to the floor: large, one above another, some overlapping others, most cut by the right edge.`}

${kitStyle(palette, true, short)}` : `A backdrop for a live stream, 16:9: ${place}. Seen straight on at eye level.
The left third, from top to bottom, is plain bare wall with nothing on it: something is put over it later.
The middle holds only bare wall, skirting board and floor.
The things this place is known by are all in the right third, one lived-in corner: close together, some overlapping others, some cut by the right edge.

${kitStyle(palette, true, short)}`, most)

/** the quiet picture for the start, the break and the end: the same place close up, the middle across left plain for
 *  a title. like: it is shown the backdrop. Upright, the title, the countdown and a line stand one under another, and a
 *  phone's app covers the lowest part: the empty part is the upper two thirds */
export const waitPrompt = (theme: Theme, like: boolean, most?: number, upright = false) => fit(theme, ({ place, waitView, palette }, short) => upright ? `${like ? KIT_REF : ''}A quiet picture of the same set, tall 9:16: ${waitView}. Close, seen straight on, filling the picture from top to bottom.${like ? '' : ` It is in this place: ${place}.`}
${short ? 'The upper two thirds stay plain and empty.' : 'From the top down to two thirds of the height, from the left edge to the right edge, it stays plain and empty: a title is set there later.'}
Small things only in the bottom third, at the left and at the right.

${kitStyle(palette, true, short)}` : `${like ? KIT_REF : ''}A quiet picture of the same set, 16:9: ${waitView}. Close and wide, seen straight on, filling the picture.${like ? '' : ` It is in this place: ${place}.`}
Across the middle, from the left edge to the right edge, it stays plain and empty: a title is set there later.
Small things only along the bottom and at the far left and far right.

${kitStyle(palette, true, short)}`, most)

/** the backdrop picked with nothing in it, and the quiet view with nothing in front: what the things are put on. Both are
 *  shown the backdrop (every model that can leave a background out can be shown a picture) */
export const emptyPrompt = (theme: Theme, most?: number, upright = false) => fit(theme, ({ palette }, short) => `${KIT_REF}The same place, ${upright ? 'tall 9:16' : '16:9'}, with nothing in it: only the bare wall from edge to edge and the floor, with what runs along where they meet, at the same height as in the attached picture. The wall may have a faint, wide pattern a shade from its own colour. Nothing stands on the floor and nothing is on the wall.

${only(palette)}${kitStyle(palette, false, short)}`, most)
export const barePrompt = (theme: Theme, most?: number, upright = false) => fit(theme, ({ bareView, palette }, short) => `${KIT_REF}A quiet view in the same place, ${upright ? 'tall 9:16' : '16:9'}, with nothing in front of it: ${bareView}. Seen close and straight on, filling the picture from edge to edge; the ledge takes the lowest eighth. Nothing stands on the ledge and nothing hangs at the sides.

${only(palette)}${kitStyle(palette, false, short)}`, most)

const ALONE = 'Each thing is isolated on a transparent background: nothing behind it or under it, no cast shadow, no white rim.'
/** the place's large things, each whole and by itself, those on the wall above those on the floor; the quiet view's, as
 *  they stand in it from left to right. Cut apart after, in this order (kitPictures.ts) */
export const thingsPrompt = (theme: Theme, most?: number) => fit(theme, ({ wall, floor, palette }, short) => `${KIT_REF}The large things of the same place taken apart, each drawn on its own, on one sheet: two rows of three, each in its own third, wide empty space between them so that no two come near each other. What is in the attached picture looks as it does there, but whole on every side.
Top row, seen straight on: ${wall.map((s, i) => `${i + 1} ${s}`).join('; ')}.
Bottom row, seen straight on: ${floor.map((s, i) => `${i + 4} ${s}`).join('; ')}.
What belongs to one thing touches it. ${ALONE}

${only(palette)}${kitStyle(palette, false, short)}`, most)
export const sillPrompt = (theme: Theme, most?: number) => fit(theme, ({ hang, sill, palette }, short) => `${KIT_REF}A sheet with five separate things in one row, wide empty space between them so that no two come near each other. From left to right: 1 ${hang}, for the left side, narrow, as high as the sheet; ${sill.map((s, i) => `${i + 2} ${s}`).join('; ')}; 5 the first one again, turned the other way, for the right side.
What belongs to one thing touches it. ${ALONE}

${only(palette)}${kitStyle(palette, false, short)}`, most)
/** the stickers, all on one sheet so they come out as one set; cut apart after (kitPictures.ts) */
export const stickerPrompt = (theme: Theme, like: boolean, most?: number) => fit(theme, ({ place, stickers, palette }, short) => `${like ? KIT_REF : `Small things from this place: ${place}.\n`}A sheet with ${COUNT[stickers.length]} small separate things, ${stickers.length > 3 ? `two rows of ${COUNT[Math.ceil(stickers.length / 2)]}` : 'in one row'}, wide empty space between them so that no two come near each other:
${stickers.map((s, i) => `${i + 1} ${s}`).join('; ')}.
${ALONE}

${kitStyle(palette, false, short)}`, most)
/** the gift alerts' three pictures, on one sheet, in the order of their Tier (widgets.ts). As high as each other: how big
 *  each is shown is the alert's (widgetPaint.ts), and a small one would be blurred */
export const giftPrompt = (theme: Theme, like: boolean, most?: number) => fit(theme, ({ place, gifts, palette }, short) => `${like ? KIT_REF : `Small things from this place: ${place}.\n`}A sheet with ${COUNT[gifts.length]} small separate things in one row across the middle, all about the same height, wide empty space between them so that no two come near each other. From left to right:
${gifts.map((s, i) => `${i + 1} ${s}`).join('; ')}.
Each has a simple shape that reads at a small size. ${ALONE}

${kitStyle(palette, false, short)}`, most)
