// What an image model is asked for (drawPicture.ts): the streamer's words, and what makes a picture fit this stage — the
// room the cast needs in front of a background, the hand the characters are drawn in, the overlays' colours as accents.
// Each part is here because a picture without it, put on the stage with the cast and the overlays, was worse. Two to
// keep out: a mention of the overlays' panels (they get painted), and "softer than the character" (a grey veil on all).
// Shown the cast, a model also takes its colours and its even light, so a night comes out pale: both are refused in words.
import type { Draw } from './drawPicture'
import type { Look } from './widgets'

/** like: it is shown the cast. cast: where each stands across the stage, 0 left … 1 right. most: the characters it takes */
export type Fit = { like: boolean; cast: readonly number[]; upright?: boolean; most?: number }

const HUES: [number, string][] = [[14, 'red'], [42, 'orange'], [66, 'yellow'], [160, 'green'], [192, 'turquoise'], [252, 'blue'], [290, 'violet'], [342, 'pink'], [361, 'red']]
/** a colour in words: written as #rrggbb it gets painted as writing, or over everything */
export function colourName(hex: string) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255].map((c) => c / 255)
  const most = Math.max(r, g, b), least = Math.min(r, g, b), l = (most + least) / 2, d = most - least, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  if (l > .985 || l > .96 && d < .02) return 'white'
  if (l < .04) return 'black'
  if (s < .12) return l < .25 ? 'near-black' : l > .75 ? 'pale grey' : 'grey'
  const h = (most === r ? (g - b) / d + 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 % 360, hue = HUES.find(([to]) => h < to)![1]
  if (l > .94 && (hue === 'orange' || hue === 'yellow')) return 'cream white'
  if ((hue === 'orange' || hue === 'yellow') && s < .4 && l > .5) return 'beige'
  if (hue === 'orange' && l < .42) return s < .4 || l < .25 ? 'dark brown' : 'caramel brown'
  return `${l < .12 ? 'near-black ' : l < .3 ? 'dark ' : l > .86 ? 'very pale ' : l > .72 ? 'pale ' : s < .45 ? 'muted ' : ''}${hue}`
}
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six']
const listed = (all: string[]) => { const each = [...new Set(all)]; return each.length > 1 ? `${each.slice(0, -1).join(', ')} and ${each.at(-1)}` : each[0] }
/** bare words have no box: only their accent is seen */
const colours = (look: Look) => listed((look.shape === 'none' ? [look.accent] : [look.bg, look.line, look.accent]).map(colourName))

function backgroundPrompt(look: Look, { like, cast, upright }: Fit) {
  const sides = [...new Set(cast.map((x) => x < .4 ? 'on the left' : x > .6 ? 'on the right' : 'in the middle'))], middle = sides.length === 1 && sides[0] === 'in the middle', one = cast.length === 1
  const them = one ? 'the character' : 'the characters'
  const open = 'the far end of the place, calm, soft and out of focus.'
  return `${!cast.length ? 'A background painting for a live stream. Nobody is in the painting.'
    : `A background painting for a live stream. Later ${one ? 'a character is' : `${COUNT[cast.length] ?? 'several'} characters are`} put in front of it, ${listed(sides)}, so nobody is in the painting itself.`}

One real place seen at eye level, with something near, something further, and a far end. ${!cast.length ? `What the place is known by is large and easy to make out.`
    : middle && !upright ? `What the place is known by stands to the left and to the right of the middle, large enough to be seen beside ${them}. The middle opens onto ${open}`
    : `What the place is known by stands ${upright ? 'above and beside' : 'beside'} ${them}, large enough to be seen there. Behind ${them} it opens onto ${open}`}
${like ? `Paint it the way ${them} in the attached picture ${one ? 'is' : 'are'} made: the same edges, the same way of shading. Take only that from it, and where ${them} will stand. The colours of the hair and the clothes, the even light and the grey background stay out of the painting.`
    : 'Paint it as the background of a well-made 2D anime film: fine clean lines, soft shading, clear colours.'}
The hour and the weather are the ones in the first line, and all the light comes from them: at night the painting is dark, lit by its own lamps, windows or moon, and darker than ${cast.length ? them : 'a day would be'}. Dark parts keep their colour; no fog, no grey veil.
The place has its own natural colours. Only as accents, in the light and in small things: ${colours(look)}.
No people, no writing, no logos, no signboards, no blank boards. The painting runs to all four edges without frame, border or panel.`
}
const stickerPrompt = (look: Look, { like }: Fit) => `One small picture laid over a live stream as a decoration: this one subject, whole, filling most of the square. It is shown small, so its outline is simple and readable and it has few details.
${like ? 'Draw it the way the attached picture is made: the same edges, the same shading. Take only that from it: whoever is in it, their colours, their clothes and their ornaments have no place in this picture.' : 'A clean 2D anime drawing: fine dark outline, soft shading.'}
The subject has its own natural colours. As accents, if any: ${colours(look)}.
Isolated on a transparent background: nothing behind it or under it, no ground, no cast shadow, no white rim, no glow. No letters, no writing.`

/** for a model that takes few words: the same, said once */
const brief = (what: Draw, look: Look, { cast }: Fit) => what === 'sticker' ? 'One subject alone and whole, simple outline, clean 2D anime drawing, no writing.'
  : `Background painting for a live stream, 2D anime film style, one real place at eye level with depth, clear light from a visible source.${cast.length ? ' Nobody in it: characters are put in front later. What the place is known by stands beside them; behind them it is open and out of focus.' : ' Nobody in it.'} Natural colours; ${colours(look)} only as accents. Night stays dark. No people, writing, signboards, frames or panels.`

export function picturePrompt(words: string, what: Draw, look: Look, fit: Fit) {
  const said = words.trim().slice(0, 600), full = `${said}\n\n${what === 'sticker' ? stickerPrompt(look, fit) : backgroundPrompt(look, fit)}`
  if (!fit.most || full.length <= fit.most) return full
  const rest = brief(what, look, fit)
  return `${said.slice(0, fit.most - rest.length - 2)}\n\n${rest}`
}
