// 一句话生成整套 on an upright stage (9:16): the first five scenes of kitAssemble.ts, stood one part above another. Where
// things go is told in shares of the stage. A phone's app covers about the top tenth and the lowest fifth of the
// picture with its own (each its own way): there is wall, floor and desk there, nothing to be read and no face. The
// overlays' colours, the pictures and the way an item is made are the wide set's, handed in by assembleKit.
import { BAR, type KitWords, type Theme } from './kitTheme'
import { chatDesk, deskBox, gameBar, gameBox, gameDesk } from './kitPictures'
import { roomItems, sillItems, strungItems } from './kitRoom'
import type { CharacterItem, ImageItem, Item, Scene, SubtitleItem, TextItem } from './scene'
import { frameScale, scallopInner } from './widgetPaint'
import type { GiftPic, WidgetItem, WidgetSettings } from './widgets'

// told by shape, not taken from kitAssemble.ts, which uses this file
type Pic = { key: string; url: string; w: number; h: number }
type Pictures = { set: Pic; things: Pic[]; wait: Pic; sill: Pic[]; desk: Pic; stickers: Pic[]; gifts: Pic[]; gameDesk: Pic }
type Make = { names: { chat: string; game: string; wall: string; frame: string; bar: string; thing: (n: number) => string; start: string; break: string; end: string; cover: string; strip: string; desk: string; sticker: (n: number) => string }; game: string; uid: () => string }
type Spot = { x: number; y: number; w: number; h: number; hidden?: boolean }
type Tools = {
  /** the scene the cast is taken from; the cast with what it wears, new copies each time */
  from: Scene; dressed: () => Item[]
  widget: (value: Partial<WidgetSettings>, x: number, y: number, w: number, h: number) => WidgetItem
  /** words on one line across the middle; how wide a line is, in letters */
  text: (t: string, y: number, h: number, px: number, look: Pick<TextItem, 'color' | 'bg' | 'edge'>) => TextItem
  wide: (t: string) => number
  scene: (name: string, set: Pic, items: Item[]) => Scene
  image: (id: string, p: Pic, name: string, x: number, y: number, w: number, h: number) => ImageItem
  /** the overlay words' size */
  size: number
  /** the game scene's wall, frame and bar */
  ground: ImageItem[]
  stickers: (pics: readonly Pic[], W: number, H: number, make: Pick<Make, 'names' | 'uid'>) => ImageItem[]
  sitting: (pics: readonly Pic[], W: number, H: number, make: Pick<Make, 'names' | 'uid'>) => ImageItem[]
  /** the gift alerts' pictures, as an alert has them */
  gifts: (pics: readonly Pic[]) => { art?: GiftPic[] }
}

/** the chat's box on each: over the left end of the desk, below the faces; beside the cast, under the game */
const CHAT = { x: .03, y: .588, w: .56, h: .19 }, GAME_CHAT = { x: .025, y: .513, w: .495, h: .262 }
const small = (p: Pic, W: number, H: number) => { const k = Math.min(W * .15 / p.w, H * .072 / p.h); return { w: p.w * k, h: p.h * k } }

/** two stickers stand on the desk to the right of the chat's box; the others wait, hidden, under the top edge */
export function uprightStickers(pics: readonly Pic[], W: number, H: number): Spot[] {
  const desk = deskBox(W, H)
  return pics.map((p, i) => {
    const { w, h } = small(p, W, H)
    return i < 2 ? { x: W * (i ? .87 : .69) - w / 2, y: desk.y + 16 * desk.k - h, w, h } : { x: W * (.06 + (i - 2) % 4 * .23), y: H * .11, w, h, hidden: true }
  })
}
/** in the game scene two sit on the bar's ends, over the lower edge of the game's frame */
export function uprightSitting(pics: readonly Pic[], W: number, H: number): Spot[] {
  const bar = gameBar(W, H)
  return pics.slice(0, 2).map((p, i) => { const { w, h } = small(p, W, H); return { x: i ? bar.x + bar.w - W * .04 - w : bar.x + W * .04, y: bar.y + bar.h * .15 - h, w, h } })
}

/** where the cast stands: the middle of the group and the width it has (the desk's cloth, or the cut-off sides would show
 *  beside it), how high one is at most, the top of the desk that hides the lowest part of each, and the size of the
 *  letters in their bubbles, least and most. narrow: a column with room for one bubble across */
type Stand = { mid: number; room: number; high: number; desk: number; letters: [number, number]; narrow?: boolean }
/** say: where its bubble may be across, how wide, and how many are under it */
type Place = Spot & { k: number; say: { from: number; to: number; w: number; up: number } }
/** the cast in the order they stand across the stage, as big as the width takes: a tall stage has no room for them where
 *  they stood. One or two side by side; three with the middle one behind and higher, its head between the others' (in a
 *  row they would be small, under an empty wall); more of them, and all in a narrow column, in a row, each over a part
 *  of the one before. Each has its bubble over its hair, beside the next one's, or where there is no room for that two
 *  lines above it (a line stays a while after it is said); one of everyone is over the middle of them */
function stand(items: Item[], subtitles: SubtitleItem[], W: number, H: number, { mid, room, high, desk, letters, narrow }: Stand) {
  const middle = (c: CharacterItem) => c.x + c.w / 2, all = items.filter((i): i is CharacterItem => i.kind === 'character')
  const shown = all.filter((c) => !c.hidden).sort((a, b) => middle(a) - middle(b)), to = new Map<string, Place>(), behind = !narrow && shown.length === 3 ? shown[1] : null
  const left = Math.max(W * .02, mid - room / 2), right = Math.min(W * .98, mid + room / 2), piled = narrow || shown.length > 3
  const place = (row: CharacterItem[], over: number) => {
    const wide = row.reduce((n, c, i) => n + c.w / c.h * high * (i < row.length - 1 ? 1 - over : 1), 0), fit = Math.min(1, room / (wide || 1))
    let x = mid - wide * fit / 2
    for (const [i, c] of row.entries()) {
      const h = high * fit, k = h / c.h, w = behind ? W * .4 : W * .47
      to.set(c.id, { x, y: desk - h * .73, w: c.w * k, h, k, say: narrow ? { from: left, to: right, w: right - left, up: i } : piled ? { from: left, to: right, w: W * .6, up: i } : row.length === 1 ? { from: left, to: right, w: W * .74, up: 0 } : i ? { from: W * .98 - w, to: W * .98, w, up: 0 } : { from: W * .02, to: W * .02 + w, w, up: 0 } })
      x += c.w * k * (1 - over)
    }
  }
  if (behind) {
    place([shown[0], shown[2]], .15)
    // its chin just over the tops of their heads; its lower edge is behind them and the chat's box
    const { y, h: front } = to.get(shown[0].id)!, h = Math.min(front * .92, room * .52 * behind.h / behind.w), k = h / behind.h
    to.set(behind.id, { x: mid - behind.w * k / 2, y: y + front * .07 - h * .36, w: behind.w * k, h, k, say: { from: left, to: right, w: W * .74, up: 0 } })
  } else place(shown, shown.length > 3 ? .42 : .35)
  // one off stays off, where it would be if it were the only one
  for (const c of all) if (c.hidden) place([c], 0)
  const cast = items.map((i) => { const m = i.kind === 'character' && to.get(i.id); return m ? { ...i, x: Math.round(m.x), y: Math.round(m.y), w: Math.round(m.w), h: Math.round(m.h) } : i })
  const back = (i: Item) => !!behind && (i.id === behind.id || i.kind === 'image' && i.attachment?.of === behind.id)
  const said = subtitles.map((s) => {
    const own = all.find((c) => c.id === s.of), highest = [...shown].sort((a, b) => to.get(a.id)!.y - to.get(b.id)!.y)[0], m = to.get((own ?? highest)?.id ?? '')
    if (!m) return s
    const say = own ? m.say : { from: left, to: right, w: Math.min(W * .74, right - left), up: 0 }
    const size = Math.round(Math.min(letters[1], Math.max(letters[0], s.size * m.k))), w = Math.round(say.w), h = Math.round(size * 3.6), x = (own ? m.x + m.w / 2 : mid) - w / 2
    return { ...s, size, w, h, x: Math.round(Math.max(say.from, Math.min(say.to - w, x))), y: Math.round(Math.max(H * .1, m.y + m.h * .1 - h - say.up * size * 3.7)) }
  })
  return { cast: [...cast.filter(back), ...cast.filter((i) => !back(i))], said, top: Math.min(H, ...shown.map((c) => to.get(c.id)!.y)) }
}

export function uprightKit(theme: Theme, pics: Pictures, make: Make, { from, dressed, widget, text, wide, scene, image, size, ground, stickers, sitting, gifts }: Tools): Scene[] {
  const { names, uid } = make, W = from.width, H = from.height, { ink, paper, line } = theme.palette, w: KitWords = theme.words
  const subtitles = () => from.items.flatMap((i) => i.kind === 'subtitle' ? [{ ...i, id: uid() }] : [])
  const desk = (p: Pic, at: ReturnType<typeof deskBox>) => image(uid(), p, names.desk, at.x, at.y, at.w, at.h)

  // the chat: the cast across the stage behind the desk, the thanks between the top and their heads, the chat over the
  // desk's left end
  const table = deskBox(W, H, chatDesk(W, H)), front = stand(dressed(), subtitles(), W, H, { mid: W / 2, room: W * .94, high: H * .664, desk: table.y, letters: [W * .034, W * .04] })
  const high = Math.min(H * .13, front.top - H * .012 - H * .105)
  const chat = scene(names.chat, pics.set, [...roomItems(pics.things, W, H, make), ...front.cast, desk(pics.desk, table), ...stickers(pics.stickers, W, H, make),
    widget({ type: 'chat', rows: 5 }, W * CHAT.x, H * CHAT.y, W * CHAT.w, H * CHAT.h), widget({ type: 'alert', words: w.thanks, ...gifts(pics.gifts) }, W * .14, H * .105, W * .72, high), ...front.said])

  // the game: its frame across the top, seen through as in the wide set, the bar with the day's line right
  // under it; below them the chat on the left and the cast on the right behind the small desk
  const box = gameBox(W, H), bar = gameBar(W, H), little = deskBox(W, H, gameDesk(W, H)), inner = scallopInner(bar.x, bar.y, bar.w, bar.h, frameScale(size, bar.w, bar.h))
  const letters = Math.floor(Math.min(W * .042, inner.h * .7, inner.w / (wide(w.game) + 2))), beside = stand(dressed(), subtitles(), W, H, { mid: W * gameDesk(W, H).mid, room: W * .41, high: H * .33, desk: little.y, letters: [W * .03, W * .034], narrow: true })
  const game: Scene = { ...from, id: uid(), name: names.game, background: make.game, backgroundAsset: undefined, items: [...ground, ...beside.cast,
    desk(pics.gameDesk, little), ...sitting(pics.stickers, W, H, make),
    widget({ type: 'chat', rows: 8 }, W * GAME_CHAT.x, H * GAME_CHAT.y, W * GAME_CHAT.w, H * GAME_CHAT.h), widget({ type: 'alert', words: w.thanks, ...gifts(pics.gifts) }, W * .22, box.y + H * .014, W * .56, H * .085),
    { id: uid(), group: BAR, kind: 'text', text: w.game, size: letters, font: 'round', color: ink, bg: 'transparent', align: 'left', x: Math.round(inner.x + letters * .8), y: Math.round(inner.y), w: Math.round(inner.w - letters * 1.6), h: Math.round(inner.h) },
    ...beside.said] }

  // the quiet screens: the title, the countdown before the start, and the line under it, one under another in the upper
  // middle
  const quiet = (name: string, title: string, sub: string, countdown: boolean) => scene(name, pics.wait, [...strungItems(pics.things, W, H, make), ...sillItems(pics.sill, W, H, make), ...dressed().map((i) => ({ ...i, hidden: true })), text(title, H * (countdown ? .23 : .3), H * .12, W * .17, { color: paper, bg: 'transparent', edge: line }),
    ...(countdown ? [widget({ type: 'countdown', title: '', done: w.done, secs: 300 }, W * .25, H * .365, W * .5, H * .1)] : []),
    text(sub, H * (countdown ? .493 : .435), H * .044, W * .045, { color: ink, bg: paper })])
  return [chat, game, quiet(names.start, w.start, w.startSub, true), quiet(names.break, w.break, w.breakSub, false), quiet(names.end, w.end, w.endSub, false)]
}
