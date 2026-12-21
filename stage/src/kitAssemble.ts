// 一句话生成整套, put together: four new scenes after the ones there are — the chat, with the cast as it stands in the
// scene being edited, and the three quiet screens (starting soon, a break, the end) with the cast stepped off. The
// scenes already there are left as they are; the caller puts the project in place in one step, so one undo takes it all.
import type { Item, Project, Scene, TextItem } from './scene'
import { deskBox } from './kitPictures'
import { kitLook, type Theme } from './kitTheme'
import { readWidget, type WidgetItem, type WidgetSettings } from './widgets'

export type Pic = { key: string; url: string; w: number; h: number }
/** the pictures, kept as assets: the backdrop picked, the quiet picture, the desk, the stickers cut from their sheet */
export type KitPictures = { set: Pic; wait: Pic; desk: Pic; stickers: Pic[] }
export type KitNames = { chat: string; start: string; break: string; end: string }
type Make = { names: KitNames; background: (url: string) => string; uid: () => string }

const fitIn = (p: Pic, w: number, h: number) => { const k = Math.min(w / p.w, h / p.h); return { w: Math.round(p.w * k), h: Math.round(p.h * k) } }

export function assembleKit(project: Project, from: Scene, theme: Theme, pics: KitPictures, { names, background, uid }: Make): Project {
  const W = from.width, H = from.height, look = kitLook(theme.palette), size = Math.max(16, Math.round(Math.min(W, H) * .024)), ink = theme.palette.ink
  const words = { thanks: theme.words.thanks, goal: '', soon: theme.words.soon, done: theme.words.done }
  const widget = (value: Partial<WidgetSettings>, x: number, y: number, w: number, h: number): WidgetItem => {
    const id = uid()
    return { id, kind: 'widget', ...readWidget({ ...value, look, size }, words, id)!, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
  }
  const image = (p: Pic, name: string, x: number, y: number, w: number, h: number, hidden = false): Item =>
    ({ id: uid(), kind: 'image', asset: p.key, url: p.url, name, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rotation: 0, flip: false, ...(hidden ? { hidden } : {}) })
  const text = (t: string, y: number, h: number, px: number): TextItem => ({ id: uid(), kind: 'text', text: t, size: Math.round(px), color: ink, bg: 'transparent', x: Math.round(W * .08), y: Math.round(y), w: Math.round(W * .84), h: Math.round(h) })
  const scene = (name: string, set: Pic, items: Item[]): Scene => ({ ...from, id: uid(), name, background: background(set.url), backgroundAsset: set.key, items })

  // the chat: the cast as it is, the desk in front of them, their subtitles in front of that
  const cast = from.items.filter((i) => i.kind === 'character'), subtitles = from.items.filter((i) => i.kind === 'subtitle').map((i) => ({ ...i, id: uid() }))
  const desk = deskBox(W, H), shown = cast.filter((c) => !c.hidden)
  // the thanks over the middle, kept clear of the heads below it
  const aw = W * .3, ax = (W - aw) / 2, ay = H * .03, heads = shown.filter((c) => c.x < ax + aw && c.x + c.w > ax).map((c) => c.y)
  const ah = Math.min(H * .2, Math.max(H * .12, Math.min(H, ...heads) - H * .015 - ay))
  // two stickers stand on the desk at its ends; the others wait, hidden, for the streamer to show where they like
  const stickers = pics.stickers.map((p, i) => {
    const { w, h } = fitIn(p, W * .09, H * .12), on = i < 2, at = desk.x + (i ? desk.w * .95 - w : desk.w * .05)
    return on ? image(p, theme.stickers[i] ?? '', at, desk.y + 16 * desk.k - h, w, h)
      : image(p, theme.stickers[i] ?? '', W * (.62 + (i - 2) % 4 * .09), H * .06, w, h, true)
  })
  const chat = scene(names.chat, pics.set, [...cast, image(pics.desk, names.chat, desk.x, desk.y, desk.w, desk.h), ...stickers,
    widget({ type: 'chat', rows: 8 }, W * .055, H * .2, W * .23, H * .64), widget({ type: 'alert', words: theme.words.thanks }, ax, ay, aw, ah), ...subtitles])

  // the quiet screens: the cast off, a title and a line under it in the middle; before the start, the countdown too
  const off = cast.map((c) => ({ ...c, hidden: true })), w = theme.words
  const quiet = (name: string, title: string, sub: string, countdown: boolean) => scene(name, pics.wait, [...off, text(title, H * (countdown ? .24 : .3), H * .18, H * .11),
    ...(countdown ? [widget({ type: 'countdown', title: w.soon, done: w.done, secs: 300 }, W * .39, H * .43, W * .22, H * .16)] : []),
    text(sub, H * (countdown ? .61 : .5), H * .08, H * .036)])
  const scenes = [chat, quiet(names.start, w.start, w.startSub, true), quiet(names.break, w.break, w.breakSub, false), quiet(names.end, w.end, w.endSub, false)]
  return { active: chat.id, scenes: [...project.scenes, ...scenes] }
}
