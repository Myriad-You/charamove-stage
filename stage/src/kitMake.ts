// 一句话生成整套, as it runs: the text model plans the set (kitTheme.ts), three backdrops are drawn at once and shown as
// each comes, the streamer picks one, the quiet picture, the stickers and the gifts are drawn after it, and the scenes are
// put together (kitAssemble.ts). The run lives here, not in the card: what was started finishes when the card is closed.
// Nothing paid for is thrown away or paid for twice: the last three backdrops stay until there is a new one, what was
// drawn after a backdrop is kept with it, and a try after a failure draws only what is missing (the desks and the game
// scene's frame are drawn here, for nothing, each time a set is put in). KitMaker.tsx shows it.
import { useSyncExternalStore } from 'react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, askModel, failed, modelOf, type BrainConfig } from './brain'
import { features } from './core/platform'
import { outputOn } from './conversation'
import { drawPicture, pictureService } from './drawPicture'
import { getLocale, tr } from './i18n'
import { actors } from './actors'
import { assembleKit, giftArt, sittingItems, stickerItems, wipeStickers, type KitNames, type Pic } from './kitAssemble'
import { giftPrompt, setPrompt, stickerPrompt, waitPrompt } from './kitPrompt'
import { coverStickers, type Head } from './kitCover'
import { coverStripFile, cutSheet, deskFile, gameDesk, gameFrameFile } from './kitPictures'
import { pastelTheme, readTheme, themePrompt, type Theme } from './kitTheme'
import { store, uid, type ImageItem, type Item, type Scene } from './scene'
import { ui } from './shell/ui'
import { LANGUAGE } from './widgetLook'

/** a backdrop: drawn; not drawn, and why; or (null) not yet */
export type Shot = { file: File; url: string } | { error: string } | null
export const isDrawn = (s: Shot | undefined): s is { file: File; url: string } => !!s && 'file' in s
/** what is drawn after a backdrop, each kept as it comes: a sheet as it came, and the stickers or gifts once cut from it */
type Rest = { wait?: File; sheet?: File; stickers?: File[]; giftSheet?: File; gifts?: File[] }
/** what a set can do without */
type Extras = { stickers: boolean; gifts: boolean }
/** a set ready to be put on the stage. upright: its pictures are; there: the project's scenes as it was asked for; lost:
 *  why it lacks stickers or gifts */
type Job = { theme: Theme; upright: boolean; file: File; rest: Rest; there: string[]; lost: string }
export type Kit = {
  step: '' | 'plan' | 'sets' | 'rest' | 'put'; theme: Theme | null; /** the backdrops are, for an upright stage */ upright: boolean; sets: Shot[]; drawn: number; total: number; error: string
  /** all drawn, and not put on the stage (another project was open, or the stage turned the other way): kept, whatever is drawn
   *  after, until put in or let go */
  held: Job[]
  /** put on the stage without its stickers, its gifts or both: they can still go into these scenes, the set's chat, its
   *  game and its cover, and onto the curtain of all of them */
  lost: Extras & { scene: string; game: string; cover: string; all: string[]; theme: Theme; file: File } | null
}
const SETS = 3
let kit: Kit = { step: '', theme: null, upright: false, sets: [], drawn: 0, total: 0, error: '', held: [], lost: null }, run: AbortController | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<Kit>) => { kit = { ...kit, ...patch }; listeners.forEach((f) => f()) }
export const useKit = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => kit)

const rests = new WeakMap<File, Map<string, Rest>>()
function restOf(file: File, model: string): Rest {
  const all = rests.get(file) ?? new Map<string, Rest>(), rest = all.get(model) ?? {}
  rests.set(file, all); all.set(model, rest)
  return rest
}
const sheetsToDraw = (rest: Rest | undefined, want: Extras) => (want.stickers && !rest?.stickers && !rest?.sheet ? 1 : 0) + (want.gifts && !rest?.gifts && !rest?.giftSheet ? 1 : 0)
/** how many pictures are still to be drawn for the set of this backdrop (none picked: of any new one); clear: the model
 *  can leave the background out, so there are stickers and gifts */
export function toDraw(shot: Shot | undefined, model: string, clear: boolean) {
  const rest = isDrawn(shot) ? rests.get(shot.file)?.get(model) : undefined
  return (rest?.wait ? 0 : 1) + sheetsToDraw(rest, { stickers: clear, gifts: clear })
}
/** the same for what a set was put in without */
export const lostToDraw = (lost: NonNullable<Kit['lost']>, model: string) => sheetsToDraw(rests.get(lost.file)?.get(model), lost)
/** what is missing, in words */
export const extrasNamed = ({ stickers, gifts }: Extras) => stickers && gifts ? tr('贴纸和礼物图') : gifts ? tr('礼物图') : tr('贴纸')

/** the words the set starts with where the model gives none, in the streamer's language */
const defaults = () => pastelTheme({ start: tr('马上开播'), startSub: tr('先去倒杯水吧'), break: tr('休息一下'), breakSub: tr('马上回来'), end: tr('今天就到这里'), endSub: tr('下次见'), thanks: tr('谢谢 {name}！'), done: tr('开始啦！'), game: tr('今天边玩边聊'), cover: tr('一起来玩') })
const names = (): KitNames => ({ chat: tr('闲聊'), game: tr('游戏'), frame: tr('游戏框'), start: tr('马上开播'), break: tr('休息'), end: tr('下播'), cover: tr('封面'), strip: tr('花边条'), desk: tr('桌子'), sticker: (n) => tr('贴纸 {0}', n) })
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
const closed = () => ui.get().pop !== 'widgets'
/** what went wrong, in the card; said at the bottom of the window when the card is closed */
const tell = (error: string) => { set({ error }); if (closed()) ui.say(error) }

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
  const at = serviceOf(brain), upright = isUpright(), answer = await askModel(at.c, [{ role: 'system', content: themePrompt(LANGUAGE[getLocale()] ?? 'English') }, { role: 'user', content: words.slice(0, 300) }], 900, signal)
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
})

/** a backdrop that didn't come, drawn again by itself */
export const redrawKit = (brain: BrainConfig, model: string, i: number) => go('sets', 1, async (signal, here) => {
  const at = serviceOf(brain), theme = kit.theme, put = (shot: Shot) => set({ sets: kit.sets.map((s, n) => n === i ? shot : s) })
  if (!theme || isDrawn(kit.sets[i])) return
  put(null)
  const made = await backdrop(at, theme, model, kit.upright, signal)
  if (here()) put(shotOf(made))
})

const dataUrl = (file: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file) })
const kept = async (file: File): Promise<Pic> => { const { key, url, w, h } = await pictureFile(file); return { key, url, w, h } }

/** draws after a backdrop, for `rest`: the quiet picture, and the stickers and the gifts, kept only once they are cut */
async function drawer({ c, service }: ReturnType<typeof serviceOf>, { theme, upright, file, rest }: Pick<Job, 'theme' | 'upright' | 'file' | 'rest'>, model: string, signal: AbortSignal, here: () => boolean) {
  const like = service.sees ? await dataUrl(file) : undefined
  const draw = async (what: 'background' | 'sticker', prompt: string) => {
    const made = await drawPicture(c, { model, what, upright, prompt, ...(like ? { like } : {}) }, signal, net)
    if (here()) set({ drawn: kit.drawn + 1 })
    return made
  }
  return {
    wait: async () => { rest.wait ??= await draw('background', waitPrompt(theme, !!like, service.most, upright)) },
    // the sheet is kept before it is cut, so one cancelled while it is cut isn't drawn again; one that is no stickers goes
    stickers: async () => {
      if (rest.stickers) return
      const sheet = rest.sheet ??= await draw('sticker', stickerPrompt(theme, !!like, service.most))
      try { rest.stickers ??= await cutSheet(sheet, theme.stickers.length) } catch (e) { if (rest.sheet === sheet) rest.sheet = undefined; throw e }
    },
    gifts: async () => {
      if (rest.gifts) return
      const sheet = rest.giftSheet ??= await draw('sticker', giftPrompt(theme, !!like, service.most))
      try { rest.gifts ??= await cutSheet(sheet, theme.gifts.length, true) } catch (e) { if (rest.giftSheet === sheet) rest.giftSheet = undefined; throw e }
    },
  }
}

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
  const [wait, ...sheets] = await Promise.allSettled([draw.wait(), clear ? draw.stickers() : null, clear ? draw.gifts() : null])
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
  const pics = { set: await kept(file), wait: await kept(rest.wait!), desk: await kept(await deskFile(theme.palette, width, height)), stickers: await Promise.all((rest.stickers ?? []).map(kept)), gifts: await Promise.all((rest.gifts ?? []).map(kept)),
    game: await kept(await gameFrameFile(theme.palette, width, height)), gameDesk: await kept(await deskFile(theme.palette, width, height, gameDesk(width, height))), strip: await kept(await coverStripFile(theme.palette, width, height)) }
  if (!here()) return
  const other = !anywhere && !store.project().scenes.some((s) => job.there.includes(s.id))
  if (other || isUpright() !== job.upright) {
    set({ held: [...kit.held.filter((j) => j.rest !== rest), job] })
    // that the stage stands the other way is said in the card for as long as it does (KitMaker.tsx)
    if (other) tell(tr('项目换了，画好的图还留着')); else if (closed()) ui.say(turned(job.upright))
    return
  }
  // while someone may be watching, the stage stays on the scene it is on
  const stay = outputOn(), made = store.addScenes((now, from) => assembleKit(now, from, theme, pics, { names: names(), background: imageBackground, game: gameGround(), uid, head: headOf }), !stay), [chat, game] = made
  // the pictures are shared by every try at this set: what was drawn since is there, and a copy that waited is done with
  const lacks: Extras = { stickers: !rest.stickers, gifts: !rest.gifts }, what = extrasNamed(lacks), lost = (lacks.stickers || lacks.gifts) && job.lost && tr('{0}没画出来，其余的都放好了：{1}', what, job.lost)
  set({ held: kit.held.filter((j) => j.rest !== rest), lost: lost ? { ...lacks, scene: chat.id, game: game.id, cover: made.at(-1)!.id, all: made.map((s) => s.id), theme, file } : null, error: lost || '' })
  if (lost && lacks.gifts) { ui.say(stay ? tr('{0}没画出来，其余的放好了，没有切过去，「闲聊」在「镜头」里；可以在「直播素材」里只补这些', what) : tr('{0}没画出来，其余的放好了，现在在「闲聊」；可以在「直播素材」里只补这些', what)); return }
  ui.say(lost ? (stay ? tr('贴纸没画出来，其余的放好了：加了 6 个镜头，没有切过去，「闲聊」在「镜头」里；可以在「直播素材」里只补贴纸') : tr('贴纸没画出来，其余的放好了：加了 6 个镜头，现在在「闲聊」；可以在「直播素材」里只补贴纸'))
    : stay ? tr('整套做好了：加了 6 个镜头，没有切过去；聊天用的叫「闲聊」，在「镜头」里') : tr('整套做好了：加了 6 个镜头，现在在「闲聊」'))
}

/** only what the set was put on the stage without, into its scenes, those still there, in one step: the
 *  stickers into its chat, its game and its cover and onto its curtain, the gifts' pictures into the gift alerts that have none */
export const addLost = (brain: BrainConfig, model: string) => go('rest', 0, async (signal, here) => {
  const lost = kit.lost, at = serviceOf(brain)
  if (!lost) return
  const bare = (i: Item) => i.kind === 'widget' && i.type === 'alert' && !i.art
  /** what can still be put in, looked at before it is paid for and again once it is drawn */
  const places = () => {
    const there = (id: string) => store.project().scenes.find((s) => s.id === id), chat = there(lost.scene), game = there(lost.game), any = lost.all.map(there).find(Boolean)
    const alerts = [chat, game].filter((s): s is Scene => !!s?.items.some(bare)), want: Extras = { stickers: lost.stickers && !!any, gifts: lost.gifts && alerts.length > 0 }
    if (any && (want.stickers || want.gifts)) return { any, chat, game, alerts, want }
    set({ lost: null }); tell(!any ? tr('这一套的镜头都不在了，{0}没处放', extrasNamed(lost)) : tr('那两个镜头里没有等着配图的礼物提醒了，礼物图没处放'))
    return null
  }
  const before = places()
  if (!before) return
  const rest = restOf(lost.file, model), { want } = before
  set({ total: sheetsToDraw(rest, want) })
  // a sheet is the same for either stage
  const draw = await drawer(at, { ...lost, upright: false, rest }, model, signal, here), made = await Promise.allSettled([want.stickers ? draw.stickers() : null, want.gifts ? draw.gifts() : null])
  if (!here()) return
  const why = whyNot(made), got: Extras = { stickers: want.stickers && made[0].status === 'fulfilled', gifts: want.gifts && made[1].status === 'fulfilled' }
  if (!got.stickers && !got.gifts) throw new Error(why)
  const pics = await Promise.all((got.stickers ? rest.stickers! : []).map(kept)), art = giftArt(await Promise.all((got.gifts ? rest.gifts! : []).map(kept))), now = here() && places()
  if (!now) return
  const { width: W, height: H } = now.any, make = { names: names(), uid }, stickers = got.stickers && now.want.stickers, change = got.gifts ? (i: Item): Item => bare(i) ? { ...i, ...art } as Item : i : undefined
  const faces = store.project().scenes.find((c) => c.id === lost.cover)?.items.filter((i) => i.kind === 'character' && !i.hidden).length ?? 0
  const items: Record<string, ImageItem[]> = stickers ? { [lost.scene]: stickerItems(pics, W, H, make), [lost.game]: sittingItems(pics, W, H, make), [lost.cover]: coverStickers(pics, W, H, faces, lost.theme, make) } : {}
  store.addImages(lost.all.map((scene) => ({ scene, items: items[scene] ?? [], ...(stickers ? { wipe: wipeStickers(pics) } : {}), ...(scene === lost.scene || scene === lost.game ? { change } : {}) })))
  // one of the two still missing can be asked for again
  const left: Extras = { stickers: want.stickers && !got.stickers, gifts: want.gifts && !got.gifts }
  set({ lost: left.stickers || left.gifts ? { ...lost, ...left } : null })
  if (why) { tell(tr('{0}没画出来：{1}', extrasNamed(left), why)); return }
  const put = extrasNamed({ stickers, gifts: got.gifts && now.want.gifts }), [first, second] = now.alerts
  ui.say(stickers ? tr('{0}放好了，在这一套的镜头里', put) : second ? tr('{0}放好了，在「闲聊」和「游戏」镜头里', put) : first === now.chat ? tr('{0}放好了，在「闲聊」镜头里', put) : tr('{0}放好了，在「游戏」镜头里', put))
})
