// 一句话生成整套, as it runs: the text model plans the set (kitTheme.ts), three backdrops are drawn at once and shown as
// each comes, the streamer picks one, the rest is drawn after it — the same room empty and its large things, a quiet view
// empty and what stands in it, the stickers, the gifts: what is on the stage is things, not one picture — and the scenes
// are put together (kitAssemble.ts). The run lives here, not in the card: what was started finishes when the card is closed.
// Nothing paid for that can be used is thrown away or paid for twice: the last three backdrops stay until there is a new
// one, what was drawn after a backdrop is kept with it, and a try after a failure draws only what is missing, or a sheet
// that couldn't be cut into its things (the desks and the game scene's frame are drawn here, for nothing, each time a
// set is put in). KitMaker.tsx shows it.
import { useSyncExternalStore } from 'react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, askModel, failed, modelOf, type BrainConfig } from './brain'
import { features } from './core/platform'
import { outputOn } from './conversation'
import { drawPicture, pictureService, type Draw } from './drawPicture'
import { getLocale, tr } from './i18n'
import { actors } from './actors'
import { assembleKit, giftArt, sittingItems, stickerItems, wipeStickers, type KitNames, type Pic } from './kitAssemble'
import { barePrompt, emptyPrompt, giftPrompt, setPrompt, sillPrompt, stickerPrompt, thingsPrompt, waitPrompt } from './kitPrompt'
import { coverItems, roomItems, sillItems, strungItems } from './kitRoom'
import { coverStickers, type Head } from './kitCover'
import { coverStripFile, cutSheet, deskFile, gameBarFile, gameDesk, gameFrameFile, gameWallFile } from './kitPictures'
import { pastelTheme, readTheme, themePrompt, type Theme } from './kitTheme'
import { store, uid, type ImageItem, type Item, type Scene } from './scene'
import { ui } from './shell/ui'
import { LANGUAGE } from './widgetLook'

/** a backdrop: drawn; not drawn, and why; or (null) not yet */
export type Shot = { file: File; url: string } | { error: string } | null
export const isDrawn = (s: Shot | undefined): s is { file: File; url: string } => !!s && 'file' in s
/** what a set can do without, each a sheet cut into its things: the room's large ones (the backdrop picked is the room,
 *  whole, until there are any), what stands in the quiet screens, the stickers, the gift alerts' pictures */
const EXTRAS = ['things', 'sill', 'stickers', 'gifts'] as const
type Extra = typeof EXTRAS[number]
type Extras = Record<Extra, boolean>
const extras = (is: (k: Extra) => boolean) => Object.fromEntries(EXTRAS.map((k) => [k, is(k)])) as Extras, any = (e: Extras) => EXTRAS.some((k) => e[k])
/** what is drawn after a backdrop, each kept as it comes: the quiet picture, the empty room the things are put in, a
 *  sheet as it came, and its things once cut from it */
type Rest = { wait?: File; room?: File; sheets: Partial<Record<Extra, File>>; cut: Partial<Record<Extra, File[]>> }
/** a set ready to be put on the stage. upright: its pictures are; there: the project's scenes as it was asked for; lost:
 *  why it lacks some of the extras */
type Job = { theme: Theme; upright: boolean; file: File; rest: Rest; there: string[]; lost: string }
export type Kit = {
  step: '' | 'plan' | 'sets' | 'rest' | 'put'; theme: Theme | null; /** the backdrops are, for an upright stage */ upright: boolean; sets: Shot[]; drawn: number; total: number; error: string
  /** all drawn, and not put on the stage (another project was open, or the stage turned the other way): kept, whatever is drawn
   *  after, until put in or let go */
  held: Job[]
  /** put on the stage without some of the extras: they can still go into these scenes, the set's chat, its game, its
   *  quiet screens and its cover, and onto the curtain of all of them. whole: the backdrop's asset, the room of the chat
   *  and the cover meanwhile */
  lost: Extras & { scene: string; game: string; quiet: string[]; cover: string; all: string[]; theme: Theme; file: File; upright: boolean; whole: string } | null
}
const SETS = 3
let kit: Kit = { step: '', theme: null, upright: false, sets: [], drawn: 0, total: 0, error: '', held: [], lost: null }, run: AbortController | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<Kit>) => { kit = { ...kit, ...patch }; listeners.forEach((f) => f()) }
export const useKit = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => kit)

const rests = new WeakMap<File, Map<string, Rest>>()
function restOf(file: File, model: string): Rest {
  const all = rests.get(file) ?? new Map<string, Rest>(), rest = all.get(model) ?? { sheets: {}, cut: {} }
  rests.set(file, all); all.set(model, rest)
  return rest
}
/** the empty room is drawn with the things: without either the backdrop picked stays the room */
const sheetsToDraw = (rest: Rest | undefined, want: Extras) => EXTRAS.reduce((n, k) => n + (want[k] ? (rest?.cut[k] || rest?.sheets[k] ? 0 : 1) + (k === 'things' && !rest?.room ? 1 : 0) : 0), 0)
/** how many pictures are still to be drawn for the set of this backdrop (none picked: of any new one); clear: the model
 *  can leave the background out, so what is in the pictures comes as things */
export function toDraw(shot: Shot | undefined, model: string, clear: boolean) {
  const rest = isDrawn(shot) ? rests.get(shot.file)?.get(model) : undefined
  return (rest?.wait ? 0 : 1) + sheetsToDraw(rest, extras(() => clear))
}
/** the same for what a set was put in without */
export const lostToDraw = (lost: NonNullable<Kit['lost']>, model: string) => sheetsToDraw(rests.get(lost.file)?.get(model), lost)
/** what is missing, in words */
export function extrasNamed(e: Extras) {
  const said: Record<Extra, string> = { things: tr('房间里的摆设'), sill: tr('等待画面的摆设'), stickers: tr('贴纸'), gifts: tr('礼物图') }
  return new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(EXTRAS.filter((k) => e[k]).map((k) => said[k]))
}

/** the words the set starts with where the model gives none, in the streamer's language */
const defaults = () => pastelTheme({ start: tr('马上开播'), startSub: tr('先去倒杯水吧'), break: tr('休息一下'), breakSub: tr('马上回来'), end: tr('今天就到这里'), endSub: tr('下次见'), thanks: tr('谢谢 {name}！'), done: tr('开始啦！'), game: tr('今天边玩边聊'), cover: tr('一起来玩') })
const names = (): KitNames => ({ chat: tr('闲聊'), game: tr('游戏'), wall: tr('墙'), frame: tr('游戏框'), bar: tr('字条'), thing: (n) => tr('摆设 {0}', n), start: tr('马上开播'), break: tr('休息'), end: tr('下播'), cover: tr('封面'), strip: tr('花边条'), desk: tr('桌子'), sticker: (n) => tr('贴纸 {0}', n) })
/** what OBS sees the game through in the game scene: the desktop app's output window is see-through there; a web page's
 *  can't be, so it is green for a chroma key */
const gameGround = () => features.shell ? 'transparent' : '#00b140'
/** where a character's face is in its picture, as last drawn */
const headOf = (id: string): Head | null => { const h = actors.get(id)?.player.getAnchor('head'); return h && h.scale > .02 ? { x: h.x, y: h.y, w: h.scale } : null }
const net = { send: aiFetch, failed }
/** whether the stage, and so a set drawn for it now, is upright; a set goes only on a stage that stands its way */
const isUpright = () => { const { width, height } = store.get(); return height > width }
/** why one drawn the other way isn't in yet */
export const turned = (upright: boolean) => upright ? tr('舞台现在不是竖屏，整套还没放：换回 9:16 再放，画好的图还留着') : tr('舞台现在是竖屏，整套还没放：换回 16:9 再放，画好的图还留着')
const message = (e: unknown) => e instanceof Error ? e.message : String(e)
/** what went wrong, in the card; said at the bottom of the window when its page is not in sight */
const tell = (error: string) => { set({ error }); ui.sayFor('set', error) }

/** one thing at a time: `work` runs, and may be cancelled (`here` false from then on) */
async function go(step: Kit['step'], total: number, work: (signal: AbortSignal, here: () => boolean) => Promise<void>) {
  if (run) return
  const control = new AbortController(), here = () => run === control
  run = control; set({ step, drawn: 0, total, error: '' })
  try { await work(control.signal, here) } catch (e) { if (here()) tell(message(e)) } finally { if (here()) { run = null; set({ step: '', drawn: 0, total: 0 }) } }
}
/** stopped where it is; what was drawn stays. The service may still charge for a picture it was drawing */
export function cancelKit() { run?.abort(); run = null; set({ step: '', drawn: 0, total: 0, sets: kit.sets.map((s) => s ?? { error: tr('已取消') }) }) }

function serviceOf(brain: BrainConfig) {
  const c = modelOf(brain), service = brain.kind === 'openai' ? pictureService(c) : null
  if (!c || !service) throw new Error(tr('先在「设置 → 连接」里设置文字模型'))
  return { c, service }
}
/** one backdrop, or why there is none */
async function backdrop({ c, service }: ReturnType<typeof serviceOf>, theme: Theme, model: string, upright: boolean, signal: AbortSignal): Promise<File | { error: string }> {
  try { return await drawPicture(c, { model, what: 'background', upright, prompt: setPrompt(theme, service.most, upright) }, signal, net) } catch (e) { return { error: message(e) } }
}
const shotOf = (made: File | { error: string }): Shot => made instanceof File ? { file: made, url: URL.createObjectURL(made) } : made

/** the plan and three backdrops to pick from. The ones there stay until the first of the new ones comes */
export const startKit = (brain: BrainConfig, words: string, model: string) => go('plan', 0, async (signal, here) => {
  const at = serviceOf(brain), upright = isUpright(), answer = await askModel(at.c, [{ role: 'system', content: themePrompt(LANGUAGE[getLocale()] ?? 'English') }, { role: 'user', content: words.slice(0, 300) }], 1600, signal)
  const theme = readTheme(answer, defaults()), sets: Shot[] = Array(SETS).fill(null)
  if (!theme) throw new Error(tr('模型没有给出能用的整套设计，换个说法再试一次'))
  if (!here()) return
  set({ step: 'sets', total: SETS })
  await Promise.all(Array.from({ length: SETS }, async (_, i) => {
    const made = await backdrop(at, theme, model, upright, signal)
    if (!here()) return
    sets[i] = shotOf(made)
    if (!sets.some(isDrawn)) return
    if (kit.theme !== theme) { for (const s of kit.sets) if (isDrawn(s)) URL.revokeObjectURL(s.url); set({ lost: null }) }
    set({ theme, upright, sets: [...sets], drawn: sets.filter(isDrawn).length })
  }))
  const none = sets.find((s) => s && !isDrawn(s))
  if (here() && !sets.some(isDrawn)) throw new Error(none && 'error' in none ? none.error : tr('模型没有返回图片，换个说法再试一次'))
  if (here()) ui.sayFor('set', tr('样图画好了，到「直播素材」的「生成整套画面」里挑一张'))
})

/** a backdrop that didn't come, drawn again by itself */
export const redrawKit = (brain: BrainConfig, model: string, i: number) => go('sets', 1, async (signal, here) => {
  const at = serviceOf(brain), theme = kit.theme, put = (shot: Shot) => set({ sets: kit.sets.map((s, n) => n === i ? shot : s) })
  if (!theme || isDrawn(kit.sets[i])) return
  put(null)
  const made = await backdrop(at, theme, model, kit.upright, signal)
  if (!here()) return
  put(shotOf(made)); ui.sayFor('set', made instanceof File ? tr('样图画好了，到「直播素材」的「生成整套画面」里挑一张') : tr(made.error))
})

const dataUrl = (file: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file) })
const kept = async (file: File): Promise<Pic> => { const { key, url, w, h } = await pictureFile(file); return { key, url, w, h } }

/** draws after a backdrop, for `rest`: the quiet picture, and the extras, kept only once they are cut */
async function drawer({ c, service }: ReturnType<typeof serviceOf>, { theme, upright, file, rest }: Pick<Job, 'theme' | 'upright' | 'file' | 'rest'>, model: string, signal: AbortSignal, here: () => boolean) {
  const like = service.sees ? await dataUrl(file) : undefined, most = service.most
  const draw = async (what: Draw, prompt: string) => {
    const made = await drawPicture(c, { model, what, upright, prompt, ...(like ? { like } : {}) }, signal, net)
    if (here()) set({ drawn: kit.drawn + 1 })
    return made
  }
  const how: Record<Extra, { what: Draw; prompt: () => string; asked: number }> = {
    things: { what: 'sheet', prompt: () => thingsPrompt(theme, most), asked: theme.wall.length + theme.floor.length }, sill: { what: 'sheet', prompt: () => sillPrompt(theme, most), asked: theme.sill.length + 2 },
    stickers: { what: 'sticker', prompt: () => stickerPrompt(theme, !!like, most), asked: theme.stickers.length }, gifts: { what: 'sticker', prompt: () => giftPrompt(theme, !!like, most), asked: theme.gifts.length },
  }
  // the sheet is kept before it is cut, so one cancelled while it is cut isn't drawn again; one that is no separate things goes
  const sheet = async (k: Extra) => {
    if (rest.cut[k]) return
    const { what, prompt, asked } = how[k], from = rest.sheets[k] ??= await draw(what, prompt())
    try { rest.cut[k] ??= await cutSheet(from, asked, k === 'stickers' || k === 'gifts' ? k : 'things', what === 'sheet' ? theme.palette.wall : undefined, k === 'things' ? 2 : 1) } catch (e) { if (rest.sheets[k] === from) rest.sheets[k] = undefined; throw e }
  }
  return {
    // with things of its own the quiet view is drawn without them
    wait: async (clear: boolean) => { rest.wait ??= await draw('background', clear ? barePrompt(theme, most, upright) : waitPrompt(theme, !!like, most, upright)) },
    extra: async (k: Extra) => {
      if (k !== 'things') return sheet(k)
      const [room, things] = await Promise.allSettled([(async () => { rest.room ??= await draw('background', emptyPrompt(theme, most, upright)) })(), sheet(k)])
      if (room.status === 'rejected') throw room.reason
      if (things.status === 'rejected') throw things.reason
    },
  }
}
const has = (rest: Rest, k: Extra) => !!rest.cut[k] && (k !== 'things' || !!rest.room)

/** why those that failed did, each reason once */
const whyNot = (all: PromiseSettledResult<unknown>[]) => [...new Set(all.flatMap((r) => r.status === 'rejected' ? [message(r.reason)] : []))].join(' · ')

/** the rest of the set after the backdrop picked, put on the stage as six new scenes in one step */
export const finishKit = (brain: BrainConfig, model: string, pick: number) => go('rest', 0, async (signal, here) => {
  const at = serviceOf(brain), { theme, upright } = kit, chosen = kit.sets[pick], clear = at.service.clear(model)
  if (!theme || !isDrawn(chosen)) return
  const { file } = chosen, rest = restOf(file, model), there = store.project().scenes.map((s) => s.id)
  set({ total: toDraw(chosen, model, clear) })
  const draw = await drawer(at, { theme, upright, file, rest }, model, signal, here)
  // each to its end: one that failed doesn't take the others, which are paid for, with it
  const [wait, ...sheets] = await Promise.allSettled([draw.wait(clear), ...(clear ? EXTRAS.map(draw.extra) : [])])
  if (!here()) return
  if (wait.status === 'rejected') throw wait.reason
  await put({ theme, upright, file, rest, there, lost: whyNot(sheets) }, here, false)
})
/** of the sets kept, the one to be put next: the last that stands as the stage does, or, with none, the last */
export const waiting = ({ held }: Pick<Kit, 'held'>): Job | undefined => held.findLast((j) => j.upright === isUpright()) ?? held.at(-1)
/** that one, put into the project that is open now */
export const putKit = () => go('put', 0, async (_, here) => { const job = waiting(kit); if (job) await put(job, here, true) })
/** the same one, let go */
export function dropHeld() { if (!run) { const job = waiting(kit); set({ held: kit.held.filter((j) => j !== job), error: '' }) } }

async function put(job: Job, here: () => boolean, anywhere: boolean) {
  set({ step: 'put' })
  const { theme, file, rest } = job, { width, height } = store.get()
  const all = (k: Extra) => Promise.all((has(rest, k) ? rest.cut[k]! : []).map(kept)), p = theme.palette
  const pics = { set: await kept(has(rest, 'things') ? rest.room! : file), things: await all('things'), wait: await kept(rest.wait!), sill: await all('sill'), stickers: await all('stickers'), gifts: await all('gifts'),
    desk: await kept(await deskFile(p, width, height)), game: await kept(await gameWallFile(p, width, height)), frame: await kept(await gameFrameFile(p, width, height)), bar: await kept(await gameBarFile(p, width, height)),
    gameDesk: await kept(await deskFile(p, width, height, gameDesk(width, height))), strip: await kept(await coverStripFile(p, width, height)) }
  if (!here()) return
  const other = !anywhere && !store.project().scenes.some((s) => job.there.includes(s.id))
  if (other || isUpright() !== job.upright) {
    set({ held: [...kit.held.filter((j) => j.rest !== rest), job] })
    // that the stage stands the other way is said in the card for as long as it does (KitMaker.tsx)
    if (other) tell(tr('项目换了，画好的图还留着')); else ui.sayFor('set', turned(job.upright))
    return
  }
  // while someone may be watching, the stage stays on the scene it is on
  const stay = outputOn(), made = store.addScenes((now, from) => assembleKit(now, from, theme, pics, { names: names(), background: imageBackground, game: gameGround(), uid, head: headOf }), !stay), [chat, game] = made
  // the pictures are shared by every try at this set: what was drawn since is there, and a copy that waited is done with
  const lacks = extras((k) => !has(rest, k)), what = extrasNamed(lacks), lost = any(lacks) && job.lost && tr('{0}没画出来，其余的都放好了：{1}', what, job.lost), ids = made.map((s) => s.id)
  set({ held: kit.held.filter((j) => j.rest !== rest), lost: lost ? { ...lacks, scene: chat.id, game: game.id, quiet: ids.slice(2, 5), cover: ids.at(-1)!, all: ids, theme, file, upright: job.upright, whole: pics.set.key } : null, error: lost || '' })
  ui.say(lost ? (stay ? tr('{0}没画出来，其余的放好了，没有切过去，「闲聊」在「镜头」里；可以在「直播素材」里只补这些', what) : tr('{0}没画出来，其余的放好了，现在在「闲聊」；可以在「直播素材」里只补这些', what))
    : stay ? tr('整套做好了：加了 6 个镜头，没有切过去；聊天用的叫「闲聊」，在「镜头」里') : tr('整套做好了：加了 6 个镜头，现在在「闲聊」；原来的画面还在，点左上角镜头名字旁的箭头切回去'), 7000)
}

/** only what the set was put on the stage without, into its scenes, those still there, in one step: the room's things
 *  behind all there is in the chat and on the cover, the room empty in the place of the whole backdrop, and what is strung up in the quiet screens;
 *  those screens' own behind their words; the stickers into the chat, the game and the cover and onto the curtain; the gifts'
 *  pictures into the gift alerts that have none */
export const addLost = (brain: BrainConfig, model: string) => go('rest', 0, async (signal, here) => {
  const lost = kit.lost, at = serviceOf(brain)
  if (!lost) return
  const bare = (i: Item) => i.kind === 'widget' && i.type === 'alert' && !i.art
  /** what can still be put in, looked at before it is paid for and again once it is drawn */
  const places = () => {
    const there = (id: string) => store.project().scenes.find((s) => s.id === id), alive = lost.all.map(there).filter((s): s is Scene => !!s), one = alive[0]
    // a room whose background the streamer has changed since keeps it, and gets no things
    const rooms = [lost.scene, lost.cover].map(there).filter((s): s is Scene => s?.backgroundAsset === lost.whole), quiet = lost.quiet.filter(there), alerts = [lost.scene, lost.game].filter((id) => there(id)?.items.some(bare))
    const place: Extras = { things: rooms.length > 0, sill: quiet.length > 0, stickers: !!one, gifts: alerts.length > 0 }, want = extras((k) => lost[k] && place[k])
    if (any(want)) return { one, rooms: rooms.map((s) => s.id), quiet, want }
    set({ lost: null }); tell(!one ? tr('这一套的镜头都不在了，{0}没处放', extrasNamed(lost)) : tr('这一套的镜头改过了，{0}没处放', extrasNamed(lost)))
    return null
  }
  const before = places()
  if (!before) return
  const rest = restOf(lost.file, model), { want } = before, asked = EXTRAS.filter((k) => want[k])
  set({ total: sheetsToDraw(rest, want) })
  const draw = await drawer(at, { ...lost, rest }, model, signal, here), made = await Promise.allSettled(asked.map(draw.extra))
  if (!here()) return
  const why = whyNot(made), got = extras((k) => want[k] && has(rest, k))
  if (!any(got)) throw new Error(why)
  const files = async (k: Extra) => Promise.all((got[k] ? rest.cut[k]! : []).map(kept)), pics = { things: await files('things'), sill: await files('sill'), stickers: await files('stickers') }, art = giftArt(await files('gifts')), room = got.things ? await kept(rest.room!) : null, now = here() && places()
  if (!now) return
  const { width: W, height: H } = now.one, make = { names: names(), uid }, put = extras((k) => got[k] && now.want[k]), change = put.gifts ? (i: Item): Item => bare(i) ? { ...i, ...art } as Item : i : undefined
  const faces = store.project().scenes.find((c) => c.id === lost.cover)?.items.filter((i) => i.kind === 'character' && !i.hidden).length ?? 0
  const items: Record<string, ImageItem[]> = put.stickers ? { [lost.scene]: stickerItems(pics.stickers, W, H, make), [lost.game]: sittingItems(pics.stickers, W, H, make), [lost.cover]: coverStickers(pics.stickers, W, H, faces, lost.theme, make) } : {}
  store.addImages(lost.all.map((scene) => ({ scene, items: items[scene] ?? [], ...(put.stickers ? { wipe: wipeStickers(pics.stickers) } : {}), ...(scene === lost.scene || scene === lost.game ? { change } : {}),
    ...(put.things && room && now.rooms.includes(scene) ? { under: (scene === lost.cover ? coverItems : roomItems)(pics.things, W, H, make), background: { from: lost.whole, url: imageBackground(room.url), asset: room.key } } : {}), ...(now.quiet.includes(scene) ? { under: [...(put.things ? strungItems(pics.things, W, H, make) : []), ...(put.sill ? sillItems(pics.sill, W, H, make) : [])] } : {}) })))
  // what is still missing can be asked for again
  const left = extras((k) => want[k] && !got[k])
  set({ lost: any(left) ? { ...lost, ...left } : null })
  if (why) { tell(tr('{0}没画出来：{1}', extrasNamed(left), why)); return }
  if (any(put)) ui.say(tr('{0}放好了，在这一套的镜头里', extrasNamed(put)))
})
