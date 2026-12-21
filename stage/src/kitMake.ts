// 一句话生成整套, as it runs: the text model plans the set (kitTheme.ts), three backdrops are drawn at once and shown as
// each comes, the streamer picks one, the quiet picture and the stickers are drawn after it, and the scenes are put
// together (kitAssemble.ts). The run lives here, not in the card: pictures that were paid for aren't lost when the card
// is closed, and what was started finishes. No page in here; KitMaker.tsx shows it.
import { useSyncExternalStore } from 'react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, askModel, failed, modelOf, type BrainConfig } from './brain'
import { drawPicture, pictureService } from './drawPicture'
import { getLocale, tr } from './i18n'
import { assembleKit, type Pic } from './kitAssemble'
import { setPrompt, stickerPrompt, waitPrompt } from './kitPrompt'
import { cutSheet, deskFile } from './kitPictures'
import { pastelTheme, readTheme, themePrompt, type Theme } from './kitTheme'
import { store, uid } from './scene'
import { ui } from './shell/ui'
import { LANGUAGE } from './widgetLook'

/** step: what is being done; sets: the backdrops drawn so far, in the order asked (null: not yet, or failed) */
export type Kit = { step: '' | 'plan' | 'sets' | 'rest' | 'put'; theme: Theme | null; sets: ({ file: File; url: string } | null)[]; drawn: number; total: number; error: string }
const SETS = 3
let kit: Kit = { step: '', theme: null, sets: [], drawn: 0, total: 0, error: '' }, run: AbortController | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<Kit>) => { kit = { ...kit, ...patch }; listeners.forEach((f) => f()) }
export const useKit = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => kit)

/** the words the set starts with where the model gives none, in the streamer's language */
const defaults = () => pastelTheme({ start: tr('马上开播'), startSub: tr('先去倒杯水吧'), break: tr('休息一下'), breakSub: tr('马上回来'), end: tr('今天就到这里'), endSub: tr('下次见'), thanks: tr('谢谢 {name}！'), soon: tr('马上开播'), done: tr('开始啦！') })
const net = { send: aiFetch, failed }
const message = (e: unknown) => e instanceof Error ? e.message : String(e)

/** stopped where it is; what was drawn stays. The service may still charge for a picture it was drawing */
export function cancelKit() { run?.abort(); run = null; set({ step: '', drawn: 0, total: 0 }) }

/** the plan and three backdrops to pick from */
export async function startKit(brain: BrainConfig, words: string, model: string) {
  cancelKit()
  const c = modelOf(brain), service = brain.kind === 'openai' ? pictureService(c) : null, control = new AbortController(), here = () => run === control
  for (const s of kit.sets) if (s) URL.revokeObjectURL(s.url)
  run = control; set({ step: 'plan', theme: null, sets: [], error: '' })
  try {
    if (!c || !service) throw new Error(tr('先在「设置 → 连接」里设置文字模型'))
    const answer = await askModel(c, [{ role: 'system', content: themePrompt(LANGUAGE[getLocale()] ?? 'English') }, { role: 'user', content: words.slice(0, 300) }], 900, control.signal)
    const theme = readTheme(answer, defaults())
    if (!theme) throw new Error(tr('模型没有给出能用的整套设计，换个说法再试一次'))
    if (!here()) return
    set({ step: 'sets', theme, sets: Array(SETS).fill(null), drawn: 0, total: SETS })
    const errors: unknown[] = []
    await Promise.all(Array.from({ length: SETS }, async (_, i) => {
      try {
        const file = await drawPicture(c, { model, what: 'background', upright: false, prompt: setPrompt(theme, service.most) }, control.signal, net)
        if (here()) set({ sets: kit.sets.map((s, n) => n === i ? { file, url: URL.createObjectURL(file) } : s), drawn: kit.drawn + 1 })
      } catch (e) { errors.push(e) }
    }))
    if (here() && !kit.sets.some(Boolean)) throw errors[0] ?? new Error(tr('模型没有返回图片，换个说法再试一次'))
  } catch (e) { if (here()) set({ error: message(e) }) } finally { if (here()) { run = null; set({ step: '', drawn: 0, total: 0 }) } }
}

const dataUrl = (file: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file) })
const kept = async (file: File): Promise<Pic> => { const { key, url, w, h } = await pictureFile(file); return { key, url, w, h } }

/** the rest of the set after the backdrop picked, put on the stage as four new scenes in one step */
export async function finishKit(brain: BrainConfig, model: string, pick: number) {
  const c = modelOf(brain), service = brain.kind === 'openai' ? pictureService(c) : null, theme = kit.theme, chosen = kit.sets[pick]
  if (!c || !service || !theme || !chosen || run) return
  const control = new AbortController(), here = () => run === control, stickers = service.clear(model)
  run = control; set({ step: 'rest', error: '', drawn: 0, total: stickers ? 2 : 1 })
  try {
    const like = service.sees ? await dataUrl(chosen.file) : undefined
    const draw = async (what: 'background' | 'sticker', prompt: string) => {
      const file = await drawPicture(c, { model, what, upright: false, prompt, ...(like ? { like } : {}) }, control.signal, net)
      if (here()) set({ drawn: kit.drawn + 1 })
      return file
    }
    // stickers that didn't come don't take the quiet picture with them, which is paid for
    let lost = false
    const [wait, sheet] = await Promise.all([draw('background', waitPrompt(theme, !!like, service.most)), stickers ? draw('sticker', stickerPrompt(theme, !!like, service.most)).catch(() => { lost = true; return null }) : null])
    if (!here()) return
    set({ step: 'put' })
    const { width, height } = store.get(), cut = sheet ? await cutSheet(sheet) : []
    const pics = { set: await kept(chosen.file), wait: await kept(wait), desk: await kept(await deskFile(theme.palette, width, height)), stickers: await Promise.all(cut.map(kept)) }
    if (!here()) return
    // the cast as it stands in the scene being edited when it is done (every scene has the stage's size)
    store.replaceProject(assembleKit(store.project(), store.get(), theme, pics, { names: { chat: tr('闲聊'), start: tr('马上开播'), break: tr('休息'), end: tr('下播') }, background: imageBackground, uid }))
    ui.say(tr('整套做好了：加了 4 个镜头，现在在「闲聊」'))
    if (lost) set({ error: tr('贴纸没画出来，其余的都放好了') })
  } catch (e) { if (here()) set({ error: message(e) }) } finally { if (here()) { run = null; set({ step: '', drawn: 0, total: 0 }) } }
}
