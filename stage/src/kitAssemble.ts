// 一句话生成整套, put together: four new scenes to go after the ones there are — the chat, with the cast as it stands in
// the scene being edited, and the three quiet screens (starting soon, a break, the end) with the cast stepped off. The
// scenes already there are left as they are; store.addScenes puts the new ones in place, so one undo takes them all.
import type { ImageItem, Item, Project, Scene, TextItem } from './scene'
import { deskBox } from './kitPictures'
import { kitLook, type Theme } from './kitTheme'
import { readWidget, type WidgetItem, type WidgetSettings } from './widgets'

export type Pic = { key: string; url: string; w: number; h: number }
/** the pictures, kept as assets: the backdrop picked, the quiet picture, the desk, the stickers cut from their sheet */
export type KitPictures = { set: Pic; wait: Pic; desk: Pic; stickers: Pic[] }
export type KitNames = { chat: string; start: string; break: string; end: string; desk: string; sticker: (n: number) => string }
type Make = { names: KitNames; background: (url: string) => string; uid: () => string }

const fitIn = (p: Pic, w: number, h: number) => { const k = Math.min(w / p.w, h / p.h); return { w: Math.round(p.w * k), h: Math.round(p.h * k) } }

/** the scene the cast is taken from: the one being edited, or, with nobody showing in it, the nearest one with somebody */
function castScene(project: Project, from: Scene): Scene {
  const at = project.scenes.findIndex((s) => s.id === from.id), far = (s: Scene) => Math.abs(project.scenes.indexOf(s) - at)
  const seen = (s: Scene) => s.items.some((i) => i.kind === 'character' && !i.hidden)
  return seen(from) ? from : project.scenes.filter(seen).sort((a, b) => far(a) - far(b))[0] ?? from
}

const image = (id: string, p: Pic, name: string, x: number, y: number, w: number, h: number, hidden = false): ImageItem =>
  ({ id, kind: 'image', asset: p.key, url: p.url, name, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rotation: 0, flip: false, ...(hidden ? { hidden } : {}) })
/** two stickers stand on the desk at its ends; the others wait, hidden, for the streamer to show where they like */
export function stickerItems(pics: readonly Pic[], W: number, H: number, { names, uid }: Pick<Make, 'names' | 'uid'>): ImageItem[] {
  const desk = deskBox(W, H)
  return pics.map((p, i) => {
    const { w, h } = fitIn(p, W * .09, H * .12), name = names.sticker(i + 1)
    return i < 2 ? image(uid(), p, name, desk.x + (i ? desk.w * .95 - w : desk.w * .05), desk.y + 16 * desk.k - h, w, h)
      : image(uid(), p, name, W * (.62 + (i - 2) % 4 * .09), H * .06, w, h, true)
  })
}

/** the four scenes, the chat first */
export function assembleKit(project: Project, now: Scene, theme: Theme, pics: KitPictures, make: Make): Scene[] {
  const from = castScene(project, now), { names, background, uid } = make
  const W = from.width, H = from.height, look = kitLook(theme.palette), size = Math.max(16, Math.round(Math.min(W, H) * .024)), { ink, paper, line } = theme.palette
  const words = { thanks: theme.words.thanks, goal: '', soon: '', done: theme.words.done }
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
  // one standing on the stage's bottom edge goes down a little, its own bubble with it: a sleeve cut off by the side of
  // its picture ended above the desk, higher still as it sways. One the streamer put elsewhere stays
  const down = Math.round(H * .06), lower = new Set(cast.filter((c) => Math.abs(c.y + c.h - H) <= 2).map((c) => c.id))
  const seated = dressed().map((i) => lower.has(i.id) ? { ...i, y: i.y + down } : i)
  const subtitles = from.items.flatMap((i) => i.kind === 'subtitle' ? [{ ...i, id: uid(), y: i.y + (lower.has(i.of) ? down : 0) }] : [])
  const desk = deskBox(W, H), shown = seated.filter((c) => c.kind === 'character' && !c.hidden)
  // the thanks over the middle, kept clear of the heads below it
  const aw = W * .3, ax = (W - aw) / 2, ay = H * .03, heads = shown.filter((c) => c.x < ax + aw && c.x + c.w > ax).map((c) => c.y)
  const ah = Math.min(H * .2, Math.max(H * .12, Math.min(H, ...heads) - H * .015 - ay))
  const chat = scene(names.chat, pics.set, [...seated, image(uid(), pics.desk, names.desk, desk.x, desk.y, desk.w, desk.h), ...stickerItems(pics.stickers, W, H, make),
    widget({ type: 'chat', rows: 8 }, W * .055, H * .2, W * .23, H * .64), widget({ type: 'alert', words: theme.words.thanks }, ax, ay, aw, ah), ...subtitles])

  // the quiet screens: the cast off, a title and a line under it in the middle; before the start, the countdown too
  const w = theme.words
  const quiet = (name: string, title: string, sub: string, countdown: boolean) => scene(name, pics.wait, [...dressed().map((i) => ({ ...i, hidden: true })), text(title, H * (countdown ? .27 : .32), H * .2, H * .14, { color: paper, bg: 'transparent', edge: line }),
    // no title of its own: the one above it says it
    ...(countdown ? [widget({ type: 'countdown', title: '', done: w.done, secs: 300 }, W * .415, H * .475, W * .17, H * .115)] : []),
    text(sub, H * (countdown ? .615 : .535), H * .066, H * .036, { color: ink, bg: paper })])
  return [chat, quiet(names.start, w.start, w.startSub, true), quiet(names.break, w.break, w.breakSub, false), quiet(names.end, w.end, w.endSub, false)]
}
