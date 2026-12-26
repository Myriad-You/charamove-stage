// 直播素材: the parts of a live picture that show the room rather than the cast — viewers' chat, thanks for a gift, a
// countdown, a goal, the time, the week's streams, the songs tonight. This file has what a stage keeps of one (its place is a Box as any item's, scene.ts) and how a set
// of them looks; what they show at a moment is widgetFeed.ts, how it is drawn widgetPaint.ts (the same in the editor,
// the output window and a video), how a look is made from a few words widgetLook.ts. No page in here.

/** SET: what every stream has a use for, put on in one go; the others are added one by one */
export const SET = ['chat', 'alert', 'goal', 'countdown'] as const, WIDGETS = [...SET, 'clock', 'schedule', 'songs'] as const
export type WidgetType = (typeof WIDGETS)[number]
export const WIDGET_LABEL: Record<WidgetType, string> = { chat: '弹幕框', alert: '礼物提醒', goal: '目标条', countdown: '倒计时', clock: '时钟', schedule: '日程表', songs: '歌单' }

export const FONTS = ['sans', 'round', 'serif', 'hand'] as const, SHAPES = ['box', 'pill', 'none'] as const
export const DECOS = ['none', 'stars', 'hearts', 'petals', 'bubbles', 'pixels'] as const, FRAMES = ['plain', 'scallop'] as const
/** colours are #rrggbb; alpha: how solid the background is; shape: each line in a box or a pill, or bare words.
 *  frame: scallop puts a scalloped edge of `paper` round each box, and the chat in one big box filled with `panel` */
export type Look = {
  bg: string; alpha: number; ink: string; accent: string; line: string; radius: number
  font: (typeof FONTS)[number]; shape: (typeof SHAPES)[number]; deco: (typeof DECOS)[number]
  frame: (typeof FRAMES)[number]; paper: string; panel: string
}
export const LOOKS: { id: string; label: string; look: Look }[] = [
  { id: 'cream', label: '奶油', look: { bg: '#fffaf0', alpha: .94, ink: '#4a3a2c', accent: '#b8641b', line: '#f0d9b5', radius: 22, font: 'round', shape: 'box', deco: 'none', frame: 'plain', paper: '#ffffff', panel: '#fffaf0' } },
  { id: 'pastel', label: '粉彩', look: { bg: '#fcfafe', alpha: 1, ink: '#4a3a66', accent: '#b03c78', line: '#8a5fab', radius: 20, font: 'round', shape: 'box', deco: 'none', frame: 'scallop', paper: '#fcfafe', panel: '#fcecf7' } },
  { id: 'sakura', label: '樱花', look: { bg: '#fff1f6', alpha: .94, ink: '#5a2a40', accent: '#c93a74', line: '#f7b6cf', radius: 28, font: 'round', shape: 'pill', deco: 'petals', frame: 'plain', paper: '#ffffff', panel: '#fff1f6' } },
  { id: 'night', label: '夜空', look: { bg: '#161a36', alpha: .86, ink: '#f2f3ff', accent: '#ffd66b', line: '#4b55a8', radius: 18, font: 'sans', shape: 'box', deco: 'stars', frame: 'plain', paper: '#ffffff', panel: '#161a36' } },
  { id: 'neon', label: '霓虹', look: { bg: '#0d0b16', alpha: .86, ink: '#f7f5ff', accent: '#39e6d0', line: '#ff4fa3', radius: 6, font: 'sans', shape: 'box', deco: 'pixels', frame: 'plain', paper: '#ffffff', panel: '#0d0b16' } },
  { id: 'letter', label: '信纸', look: { bg: '#fdfbf5', alpha: .96, ink: '#2f2b27', accent: '#a2392f', line: '#cfc4b0', radius: 4, font: 'serif', shape: 'box', deco: 'none', frame: 'plain', paper: '#ffffff', panel: '#fdfbf5' } },
  { id: 'clear', label: '无底', look: { bg: '#000000', alpha: 0, ink: '#ffffff', accent: '#ffd84d', line: '#000000', radius: 0, font: 'sans', shape: 'none', deco: 'none', frame: 'plain', paper: '#ffffff', panel: '#000000' } },
]

/** what a goal counts: 电池 or Bits given, or memberships (上舰) and subscriptions */
export type GoalOf = 'cheer' | 'sub'
/** a picture of a gift alert, kept as the project's pictures are (asset: its key; url: where it is now, as an image's) */
export type GiftPic = { asset: string; url: string }
/** what was given, by how big its picture is: a small gift, a big one, a membership or subscription */
export type Tier = 0 | 1 | 2
export const TIERS: readonly { tier: Tier; label: string }[] = [{ tier: 0, label: '小礼物' }, { tier: 1, label: '大礼物' }, { tier: 2, label: '上舰 / 订阅' }]
export const tierOf = (g: { kind: 'cheer' | 'sub' | 'gift'; count: number }, big: number): Tier => g.kind !== 'cheer' ? 2 : g.count >= big ? 1 : 0
/** a line of the schedule: when, and what is on */
export type Slot = { when: string; what: string }
export const SLOTS_MOST = 14, SONGS_MOST = 60
/** key: what it shows goes by this, kept when a scene is copied, so a goal, a countdown or a song list is the same one in every scene */
export type WidgetSettings = { key: string; look: Look; size: number } & (
  /** rows: lines at most; stay: seconds a line stays, 0 until pushed out */
  | { type: 'chat'; rows: number; stay: number }
  /** words: the headline, {name} the viewer; secs: how long one shows; volume: its sound, 0 none; art: a picture for each
   *  Tier, null where there is none (no art at all: words only); big: the 电池 or Bits given at once that make a big gift */
  | { type: 'alert'; words: string; secs: number; volume: number; big: number; art?: (GiftPic | null)[] }
  | { type: 'goal'; title: string; of: GoalOf; target: number }
  | { type: 'countdown'; title: string; secs: number; done: string }
  /** date: the day over the time */
  | { type: 'clock'; date: boolean }
  /** an empty line among the others is kept and not drawn; at: the song on now, by its line, songs.length when all are
   *  sung: kept with the songs, so a step back brings both back */
  | { type: 'schedule'; title: string; slots: Slot[] }
  | { type: 'songs'; title: string; songs: string[]; at: number })
export type WidgetItem = { id: string; x: number; y: number; w: number; h: number; hidden?: boolean; locked?: boolean; group?: string; kind: 'widget' } & WidgetSettings

const HEX = /^#[0-9a-f]{6}$/i
const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const among = <T,>(list: readonly T[], value: unknown, other: T) => list.includes(value as T) ? value as T : other
const number = (value: unknown, min: number, max: number, other: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : other
export const words = (value: unknown, most: number, other: string) => typeof value === 'string' && value.trim() ? [...value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, most).join('') : other

const channel = (c: number) => { const v = c / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return .2126 * channel(n >> 16) + .7152 * channel(n >> 8 & 255) + .0722 * channel(n & 255) }
export function contrast(a: string, b: string) { const x = light(a), y = light(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }

/** a look from anywhere (a saved stage, a model's answer), whole and readable: words too close to their background are
 *  made dark or white. Bare words have no background to be judged by (they are drawn with an edge). One saved before
 *  frames had none: plain, and its panel its own background */
export function readLook(value: unknown, base: Look = LOOKS[0].look): Look {
  const v = object(value), colour = (key: 'bg' | 'ink' | 'accent' | 'line' | 'paper', other = base[key]) => HEX.test(String(v[key])) ? String(v[key]).toLowerCase() : other
  const bg = colour('bg')
  const look: Look = {
    bg, alpha: number(v.alpha, 0, 1, base.alpha), ink: colour('ink'), accent: colour('accent'), line: colour('line'), radius: Math.round(number(v.radius, 0, 60, base.radius)),
    font: among(FONTS, v.font, base.font), shape: among(SHAPES, v.shape, base.shape), deco: among(DECOS, v.deco, base.deco),
    frame: among(FRAMES, v.frame, 'plain'), paper: colour('paper', '#ffffff'), panel: HEX.test(String(v.panel)) ? String(v.panel).toLowerCase() : bg,
  }
  if (look.shape === 'none') return look
  // a background that lets the picture through can't be read on
  look.alpha = Math.max(.5, look.alpha)
  const clear = contrast('#1d1a17', look.bg) > contrast('#ffffff', look.bg) ? '#1d1a17' : '#ffffff'
  if (contrast(look.ink, look.bg) < 4.5) look.ink = clear
  if (contrast(look.accent, look.bg) < 3) look.accent = look.ink
  return look
}

/** the three pictures as saved: one that names no kept picture is none; undefined when there is none at all */
export function readArt(value: unknown): (GiftPic | null)[] | undefined {
  if (!Array.isArray(value)) return undefined
  const art = TIERS.map(({ tier }): GiftPic | null => {
    const { asset, url } = object(value[tier])
    return typeof asset === 'string' && /^[\w-]{1,64}$/.test(asset) ? { asset, url: typeof url === 'string' && /^(?:blob|picture):.{1,2000}$/.test(url) ? url : `picture:${asset}` } : null
  })
  return art.some(Boolean) ? art : undefined
}

/** a widget's own settings as saved, made whole; null when it is none of ours */
export function readWidget(value: unknown, words_: WidgetWords, key: string): WidgetSettings | null {
  const v = object(value), type = v.type as WidgetType
  if (!WIDGETS.includes(type)) return null
  const all = { key: typeof v.key === 'string' && /^[\w-]{1,64}$/.test(v.key) ? v.key : key, look: readLook(v.look), size: Math.round(number(v.size, 12, 120, 30)) }
  // an emptied title stays empty
  const title = (key: 'title' | 'done' | 'words', other: string) => v[key] === '' ? '' : words(v[key], 60, other)
  if (type === 'chat') return { ...all, type, rows: Math.round(number(v.rows, 1, 20, 8)), stay: Math.round(number(v.stay, 0, 600, 0)) }
  if (type === 'alert') return { ...all, type, words: title('words', words_.thanks), secs: number(v.secs, 2, 20, 6), volume: number(v.volume, 0, 1, .6), big: Math.round(number(v.big, 2, 1e6, 1000)), art: readArt(v.art) }
  if (type === 'goal') return { ...all, type, title: title('title', words_.goal), of: v.of === 'sub' ? 'sub' : 'cheer', target: Math.round(number(v.target, 1, 1e8, 1000)) }
  if (type === 'clock') return { ...all, type, date: v.date !== false }
  const list = (value: unknown, most: number) => (Array.isArray(value) ? value : []).slice(0, most)
  if (type === 'schedule') return { ...all, type, title: title('title', words_.schedule), slots: list(v.slots, SLOTS_MOST).map((s) => ({ when: words(object(s).when, 30, ''), what: words(object(s).what, 60, '') })) }
  if (type === 'songs') return { ...all, type, title: title('title', words_.songs), songs: list(v.songs, SONGS_MOST).map((s) => words(s, 60, '')), at: Math.round(number(v.at, 0, SONGS_MOST, 0)) }
  return { ...all, type, title: title('title', words_.soon), secs: Math.round(number(v.secs, 1, 86_400, 300)), done: title('done', words_.done) }
}
/** the words a new one starts with, in the streamer's language (scene.ts) */
export type WidgetWords = { thanks: string; goal: string; soon: string; done: string; schedule: string; songs: string }

/** where each goes on a stage this size: chat on the left, above the caption strip (scene.ts captionBar), thanks over the cast's heads, the goal and the countdown
 *  in the top corners, the rest down the right side. On an upright stage, clear of where a phone's app puts its own chat and buttons:
 *  the schedule and the songs, seldom wanted together, share the one place left */
export function placeOf(type: WidgetType, W: number, H: number) {
  const upright = H > W
  const [x, y, w, h] = ({
    chat: upright ? [.05, .46, .62, .24] : [.03, .27, .27, .53],
    alert: upright ? [.12, .2, .76, .13] : [.32, .04, .36, .22],
    goal: upright ? [.05, .115, .55, .05] : [.71, .05, .26, .1],
    countdown: upright ? [.63, .115, .32, .06] : [.03, .085, .2, .15],
    clock: upright ? [.05, .34, .28, .065] : [.81, .16, .16, .13],
    schedule: upright ? [.34, .34, .49, .115] : [.71, .64, .26, .33],
    songs: upright ? [.34, .34, .49, .115] : [.71, .3, .26, .32],
  } as const)[type]
  return { x: Math.round(x * W), y: Math.round(y * H), w: Math.round(w * W), h: Math.round(h * H), size: Math.max(16, Math.round(Math.min(W, H) * .028)) }
}
/** left of a countdown, as it is read: 4:59, 1:02:03 */
export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds)), two = (n: number) => String(n).padStart(2, '0')
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}
/** the time of day on this computer, 24 hours: 09:05 */
export const timeOfDay = (now: number) => { const d = new Date(now), two = (n: number) => String(n).padStart(2, '0'); return `${two(d.getHours())}:${two(d.getMinutes())}` }
/** the song after the one at `at` (by 1) or before it (by -1), past the empty lines; songs.length when all are sung */
export function songFrom(songs: readonly string[], at: number, by: 1 | -1) {
  let to = Math.min(at, songs.length) + by
  while (to >= 0 && to < songs.length && !songs[to].trim()) to += by
  return to < 0 ? at : Math.min(songs.length, to)
}

// ---------------------------------------------------------------- a look made by a model (widgetLook.ts asks it)

export type Made = { look: Look; thanks?: string; goal?: string; soon?: string; done?: string }
export const lookPrompt = (language: string) => `You design matching overlays for a live stream: a chat box, a thank-you alert for gifts, a goal bar and a countdown. The user describes a style. Answer with one JSON object and nothing else:
{"bg":"#rrggbb","alpha":0.5-1,"ink":"#rrggbb","accent":"#rrggbb","line":"#rrggbb","radius":0-40,"font":${JSON.stringify(FONTS)},"shape":${JSON.stringify(SHAPES)},"deco":${JSON.stringify(DECOS)},"thanks":"","goal":"","soon":"","done":""}
bg is the background of each box, alpha how solid it is, ink the words, accent names and numbers, line the border. ink must be easy to read on bg. For font, shape and deco choose one value from the list; shape none means bare words with no box.
thanks is the alert's headline and must contain {name}; goal names the goal; soon stands over the countdown before the stream begins; done replaces it at zero. Write these four in ${language}, at most 14 characters each in Chinese or Japanese, 28 in English, in the style's mood, with no emoji.`

/** the answer read: the first JSON object in it, each part used only if it is what was asked for */
export function readMade(answer: string): Made | null {
  const from = answer.indexOf('{'), to = answer.lastIndexOf('}')
  let value: Record<string, unknown>
  try { value = JSON.parse(answer.slice(from, to + 1)) } catch { return null }
  if (!value || typeof value !== 'object' || !/^#[0-9a-f]{6}$/i.test(String(value.bg))) return null
  const text = (key: string) => words(value[key], 40, '') || undefined, thanks = text('thanks')
  return { look: readLook(value), ...(thanks?.includes('{name}') ? { thanks } : {}), goal: text('goal'), soon: text('soon'), done: text('done') }
}
