// 一句话生成整套, put together: six new scenes to go after the ones there are — the chat, with the cast as it stands in
// the scene being edited; the game, the cast small beside a frame the game shows through; and the three quiet screens
// (starting soon, a break, the end) with the cast stepped off; and the room's cover (kitCover.ts). Each is come to behind
// a curtain in the set's colours (wipe.ts). The scenes already there are left as they are; store.addScenes puts the new
// ones in place, so one undo takes them all. An upright stage has the same six, the first five laid out for it in
// kitUpright.ts.
import type { CharacterItem, ImageItem, Item, Project, Scene, SubtitleItem, TextItem } from './scene'
import { deskBox, gameBar, gameBox, gameFrame, GAME_DESK, kitSize } from './kitPictures'
import { frameScale, scallopInner } from './widgetPaint'
import { coverScene, type Head } from './kitCover'
import { roomItems, sillItems, strungItems } from './kitRoom'
import { BAR, kitLook, type Theme } from './kitTheme'
import { uprightKit, uprightSitting, uprightStickers } from './kitUpright'
import { WIPE_STICKERS, type Wipe } from './wipe'
import { readWidget, type GiftPic, type WidgetItem, type WidgetSettings } from './widgets'

export type Pic = { key: string; url: string; w: number; h: number }
/** the pictures, kept as assets: the room, empty, with its large things, or the backdrop picked, whole, where there are
 *  none; the quiet picture and what stands in it, the same; the desk, the stickers cut from their sheet, the gift alerts'
 *  three (none when they weren't drawn), the game scene's wall, frame, bar and small desk, the strip on the cover */
export type KitPictures = { set: Pic; things: Pic[]; wait: Pic; sill: Pic[]; desk: Pic; stickers: Pic[]; gifts: Pic[]; game: Pic; frame: Pic; bar: Pic; gameDesk: Pic; strip: Pic }
export type KitNames = { chat: string; game: string; wall: string; frame: string; bar: string; thing: (n: number) => string; start: string; break: string; end: string; cover: string; strip: string; desk: string; sticker: (n: number) => string }
/** game: the game scene's background, what OBS sees through: transparent in the desktop app, green on a web page. head: where a
 *  character's face is in its picture, when that is known */
type Make = { names: KitNames; background: (url: string) => string; game: string; uid: () => string; head?: (id: string) => Head | null }

/** the gift alerts' pictures, as an alert has them */
export const giftArt = (pics: readonly Pic[]): { art?: GiftPic[] } => pics.length ? { art: pics.map((p) => ({ asset: p.key, url: p.url })) } : {}

const fitIn = (p: Pic, w: number, h: number) => { const k = Math.min(w / p.w, h / p.h); return { w: Math.round(p.w * k), h: Math.round(p.h * k) } }

const setOf = ({ off: _off, ...wipe }: Wipe) => JSON.stringify(wipe)
/** a set's game: its frame lies over all of the stage */
const isGame = (s: Scene) => s.items.some((i) => i.kind === 'image' && i.locked && !i.x && !i.y && i.w === s.width && i.h === s.height)
/** the scene the cast is taken from: the one being edited, or, with nobody showing in it, the nearest one with somebody.
 *  In a set's game and on its cover they are placed for that picture alone: from either, it is the chat of that set (the
 *  same curtain; the cover has the chat's backdrop too), if it is still there */
function castScene(project: Project, from: Scene): Scene {
  const near = (to: Scene) => { const at = project.scenes.findIndex((s) => s.id === to.id), far = (s: Scene) => Math.abs(project.scenes.indexOf(s) - at); return (a: Scene, b: Scene) => far(a) - far(b) }
  const seen = (s: Scene) => s.items.some((i) => i.kind === 'character' && !i.hidden), bare = (s: Scene) => !s.items.some((i) => i.kind === 'widget')
  const found = seen(from) ? from : project.scenes.filter(seen).sort(near(from))[0] ?? from, { wipe } = found, game = isGame(found)
  if (!wipe || !game && !bare(found)) return found
  return project.scenes.filter((s) => s.id !== found.id && s.wipe && setOf(s.wipe) === setOf(wipe) && seen(s) && !isGame(s) && !bare(s) && (game || s.backgroundAsset === found.backgroundAsset)).sort(near(found))[0] ?? found
}

const image = (id: string, p: Pic, name: string, x: number, y: number, w: number, h: number, hidden = false): ImageItem =>
  ({ id, kind: 'image', asset: p.key, url: p.url, name, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rotation: 0, flip: false, ...(hidden ? { hidden } : {}) })
/** the game scene's wall, its frame and its bar, each its own: only the wall stays where it is, and the day's line goes
 *  with the bar */
export function gameGround(pics: Pick<KitPictures, 'game' | 'frame' | 'bar'>, W: number, H: number, { names, uid }: { names: Pick<KitNames, 'wall' | 'frame' | 'bar'>; uid: () => string }): ImageItem[] {
  const { hole, ...f } = gameFrame(W, H), bar = gameBar(W, H)
  return [{ ...image(uid(), pics.game, names.wall, 0, 0, W, H), locked: true }, { ...image(uid(), pics.frame, names.frame, f.x, f.y, f.w, f.h), hole }, { ...image(uid(), pics.bar, names.bar, bar.x, bar.y, bar.w, bar.h), group: BAR }]
}
/** two stickers stand on the desk at its ends; the others wait, hidden, for the streamer to show where they like */
export function stickerItems(pics: readonly Pic[], W: number, H: number, { names, uid }: Pick<Make, 'names' | 'uid'>): ImageItem[] {
  if (H > W) return uprightStickers(pics, W, H).map((b, i) => image(uid(), pics[i], names.sticker(i + 1), b.x, b.y, b.w, b.h, b.hidden))
  const desk = deskBox(W, H)
  return pics.map((p, i) => {
    const { w, h } = fitIn(p, W * .09, H * .12), name = names.sticker(i + 1)
    return i < 2 ? image(uid(), p, name, desk.x + (i ? desk.w * .95 - w : desk.w * .05), desk.y + 16 * desk.k - h, w, h)
      : image(uid(), p, name, W * (.62 + (i - 2) % 4 * .09), H * .06, w, h, true)
  })
}

/** in the game scene, the first two stickers stand on the bar, one at each end, over the lower edge of the game's frame
 *  (one very low only stands there) */
export function sittingItems(pics: readonly Pic[], W: number, H: number, { names, uid }: Pick<Make, 'names' | 'uid'>): ImageItem[] {
  if (H > W) return uprightSitting(pics, W, H).map((b, i) => image(uid(), pics[i], names.sticker(i + 1), b.x, b.y, b.w, b.h))
  const box = gameBox(W, H), bar = gameBar(W, H)
  return pics.slice(0, 2).map((p, i) => {
    const { w, h } = fitIn(p, W * .075, H * .11), x = i ? box.x + box.w - W * .03 - w : box.x + W * .03
    return image(uid(), p, names.sticker(i + 1), x, bar.y + bar.h * .15 - h, w, h)
  })
}

/** the cast made small in the right column, several of them close together, each a little behind the next, and smaller
 *  still where the desk would be too narrow for them. The game desk hides the lowest part of each, where a half-length
 *  one and its sleeves are cut off; the heads stay clear of the chat above. What they wear follows each by itself
 *  (attachments.ts). Their own subtitles are moved with them, one of everyone with the first of them, wide enough to be
 *  read, inside the column; so wide, those of several would lie over each other as they take turns (a line stays a
 *  while after it is said), so each stands a bubble of two lines above the one before it */
function inColumn(items: Item[], subtitles: SubtitleItem[], W: number, H: number) {
  const high = H * .5, mid = W * GAME_DESK.mid, room = W * .1875, over = .35, behind = .27
  const shown = items.filter((i): i is CharacterItem => i.kind === 'character' && !i.hidden), wides = shown.map((c) => c.w * high / c.h)
  const wide = wides.reduce((n, w, i) => n + w * (i < wides.length - 1 ? 1 - over : 1), 0), fit = Math.min(1, room / (wide || 1))
  const to = new Map<string, { k: number; x: number; y: number }>()
  const top = (h: number) => H * GAME_DESK.top - h * (1 - behind)
  let x = mid - wide * fit / 2
  for (const c of shown) { const k = high * fit / c.h; to.set(c.id, { k, x, y: top(c.h * k) }); x += c.w * k * (1 - over) }
  // one off stays off, where it would be if it were the only one
  for (const c of items) if (c.kind === 'character' && !to.has(c.id)) { const k = high / c.h; to.set(c.id, { k, x: mid - c.w * k / 2, y: top(high) }) }
  const cast = items.map((i) => { const m = i.kind === 'character' && to.get(i.id); return m ? { ...i, x: Math.round(m.x), y: Math.round(m.y), w: Math.round(i.w * m.k), h: Math.round(i.h * m.k) } : i })
  const said = subtitles.map((s) => {
    const c = items.find((i) => i.kind === 'character' && i.id === s.of) ?? shown[0], m = c && to.get(c.id)
    if (!c || !m) return s
    const size = Math.max(14, Math.round(s.size * Math.max(m.k, .75))), w = Math.round(Math.min(W * .22, Math.max(W * .16, s.w * m.k))), h = Math.round(Math.max(size * 3, s.h * m.k))
    const x = m.x + (s.x + s.w / 2 - c.x) * m.k - w / 2, y = m.y + (s.y + s.h - c.y) * m.k - h - Math.max(0, shown.indexOf(c as CharacterItem)) * size * 3.7
    return { ...s, size, w, h, x: Math.round(Math.min(W * .995 - w, Math.max(W * .77, x))), y: Math.round(Math.min(H - h, Math.max(0, y))) }
  })
  return { cast, said }
}

/** the stickers on the curtain of a set */
export const wipeStickers = (pics: readonly Pic[]): Wipe['stickers'] => pics.slice(0, WIPE_STICKERS).map(({ key, url }) => ({ key, url }))

/** the six scenes, the chat first, the game after it, the cover last */
export function assembleKit(project: Project, now: Scene, theme: Theme, pics: KitPictures, make: Make): Scene[] {
  const from = castScene(project, now), { names, background, uid } = make
  const W = from.width, H = from.height, look = kitLook(theme.palette), size = kitSize(W, H), { ink, paper, line } = theme.palette
  const words = { thanks: theme.words.thanks, goal: '', soon: '', done: theme.words.done, schedule: '', songs: '' }
  const widget = (value: Partial<WidgetSettings>, x: number, y: number, w: number, h: number): WidgetItem => {
    const id = uid()
    return { id, kind: 'widget', ...readWidget({ ...value, look, size }, words, id)!, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
  }
  // the words on a quiet screen, each on one line, a long one smaller (a CJK character is as wide as it is high, another
  // a little over half). The title is paper with an outline; the small line under it has a patch of paper behind it,
  // for the middle of the picture can be dark
  const wide = (t: string) => [...t].reduce((n, c) => n + (c > '\u2e7f' ? 1 : .62), 0)
  const text = (t: string, y: number, h: number, px: number, look: Pick<TextItem, 'color' | 'bg' | 'edge'>): TextItem => {
    const size = Math.round(Math.min(px, W * .8 / wide(t))), w = look.bg === 'transparent' ? W * .84 : size * (wide(t) + 1.8)
    return { id: uid(), kind: 'text', text: t, size, font: 'round', ...look, x: Math.round((W - w) / 2), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
  }
  const scene = (name: string, set: Pic, items: Item[]): Scene => ({ ...from, id: uid(), name, background: background(set.url), backgroundAsset: set.key, items })

  // the chat: the cast with what it wears (images attached to one of them, placed by the character and so with it
  // wherever it goes), the desk in front of them, their subtitles in front of that
  const cast = from.items.filter((i) => i.kind === 'character'), whose = new Set(cast.map((c) => c.id))
  const dressed = () => from.items.flatMap((i): Item[] => i.kind === 'character' ? [i] : i.kind === 'image' && i.attachment && whose.has(i.attachment.of) ? [{ ...i, id: uid() }] : [])
  // whichever way the stage stands: the cover last, the curtain on all of them
  const { wall, fill1, fill2 } = theme.palette, wipe: Wipe = { wall, paper, line, fill1, fill2, stickers: wipeStickers(pics.stickers) }
  const whole = (scenes: Scene[]) => [...scenes, coverScene(from, dressed(), theme, pics, make)].map((s) => ({ ...s, wipe }))
  if (H > W) return whole(uprightKit(theme, pics, make, { from, dressed, widget, text, scene, image, wide, size, ground: gameGround(pics, W, H, make), stickers: stickerItems, sitting: sittingItems, gifts: giftArt }))
  // one standing on the stage's bottom edge goes down a little, its own bubble with it: a sleeve cut off by the side of
  // its picture ended above the desk, higher still as it sways. One the streamer put elsewhere stays
  const down = Math.round(H * .06), lower = new Set(cast.filter((c) => Math.abs(c.y + c.h - H) <= 2).map((c) => c.id))
  const seated = dressed().map((i) => lower.has(i.id) ? { ...i, y: i.y + down } : i)
  const subtitles = from.items.flatMap((i) => i.kind === 'subtitle' ? [{ ...i, id: uid(), y: i.y + (lower.has(i.of) ? down : 0) }] : [])
  const desk = deskBox(W, H), shown = seated.filter((c) => c.kind === 'character' && !c.hidden)
  // the thanks over the middle, kept clear of the heads below it
  const aw = W * .3, ax = (W - aw) / 2, ay = H * .03, heads = shown.filter((c) => c.x < ax + aw && c.x + c.w > ax).map((c) => c.y)
  const ah = Math.min(H * .2, Math.max(H * .12, Math.min(H, ...heads) - H * .015 - ay))
  const chat = scene(names.chat, pics.set, [...roomItems(pics.things, W, H, make), ...seated, image(uid(), pics.desk, names.desk, desk.x, desk.y, desk.w, desk.h), ...stickerItems(pics.stickers, W, H, make),
    widget({ type: 'chat', rows: 8 }, W * .055, H * .2, W * .23, H * .64), widget({ type: 'alert', words: theme.words.thanks, ...giftArt(pics.gifts) }, ax, ay, aw, ah), ...subtitles])

  // the game: the wall at the bottom, locked, the frame on it, the game seen through its hole (OBS has it under the window, or keys the green
  // out), which goes with the frame wherever it is moved; the cast in the right column behind a small desk, the chat above them, the thanks over the top of the game,
  // the day's line on the bar under it, two stickers standing on it over the frame's lower edge
  const box = gameBox(W, H), bar = gameBar(W, H), table = deskBox(W, H, GAME_DESK), inner = scallopInner(bar.x, bar.y, bar.w, bar.h, frameScale(size, bar.w, bar.h))
  const letters = Math.round(Math.min(H * .034, inner.h * .62, inner.w / (wide(theme.words.game) + 2)))
  const { cast: beside, said } = inColumn(dressed(), from.items.flatMap((i) => i.kind === 'subtitle' ? [{ ...i, id: uid() }] : []), W, H)
  const game: Scene = { ...from, id: uid(), name: names.game, background: make.game, backgroundAsset: undefined, items: [...gameGround(pics, W, H, make), ...beside,
    image(uid(), pics.gameDesk, names.desk, table.x, table.y, table.w, table.h), ...sittingItems(pics.stickers, W, H, make),
    widget({ type: 'chat', rows: 6 }, W * .775, H * .09, W * .2, H * .46), widget({ type: 'alert', words: theme.words.thanks, ...giftArt(pics.gifts) }, box.x + (box.w - W * .3) / 2, box.y + H * .028, W * .3, H * .13),
    { id: uid(), group: BAR, kind: 'text', text: theme.words.game, size: letters, font: 'round', color: ink, bg: 'transparent', align: 'left', x: Math.round(inner.x + letters * .8), y: Math.round(inner.y), w: Math.round(inner.w - letters * 1.6), h: Math.round(inner.h) },
    ...said] }

  // the quiet screens: the cast off, a title and a line under it in the middle; before the start, the countdown too
  const w = theme.words
  const quiet = (name: string, title: string, sub: string, countdown: boolean) => scene(name, pics.wait, [...strungItems(pics.things, W, H, make), ...sillItems(pics.sill, W, H, make), ...dressed().map((i) => ({ ...i, hidden: true })), text(title, H * (countdown ? .27 : .32), H * .2, H * .14, { color: paper, bg: 'transparent', edge: line }),
    // no title of its own: the one above it says it
    ...(countdown ? [widget({ type: 'countdown', title: '', done: w.done, secs: 300 }, W * .415, H * .475, W * .17, H * .115)] : []),
    text(sub, H * (countdown ? .615 : .535), H * .066, H * .036, { color: ink, bg: paper })])
  return whole([chat, game, quiet(names.start, w.start, w.startSub, true), quiet(names.break, w.break, w.breakSub, false), quiet(names.end, w.end, w.endSub, false)])
}
