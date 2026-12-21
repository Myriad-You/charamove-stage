// 画一张 in the 直播素材 card: a background or a sticker drawn by the streamer's own image model, put straight on the stage
// (undone as any change), so a picture that was paid for isn't lost with the card.
import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, failed, modelOf, providerOf, type BrainConfig } from './brain'
import { Seg, Switch } from './controls'
import { tr } from './i18n'
import { drawPicture, pictureService, type Draw } from './drawPicture'
import { picturePrompt } from './picturePrompt'
import { store, uid, useScene } from './scene'
import { castPicture, shownCast, standing, trimmed } from './stagePicture'
import type { Look } from './widgets'

type Service = NonNullable<ReturnType<typeof pictureService>>
/** which of the service's image models: one it offers, the first unless another is picked, or any other by name */
export function useImageModel(service: Service | null) {
  const [name, setName] = useState(service?.models[0] ?? ''), [typed, setTyped] = useState(false)
  useEffect(() => { setName(service?.models[0] ?? ''); setTyped(false) }, [service])
  return { id: name.trim() || (service?.models[0] ?? ''), name, setName, typed, setTyped }
}
type Pick = ReturnType<typeof useImageModel>
export const ModelList = ({ service, pick }: { service: Service; pick: Pick }) => service.models.length > 1 ? <select aria-label={tr('图片模型')} title={tr('图片模型')} value={pick.typed ? '' : pick.id} onChange={(e) => { pick.setTyped(!e.target.value); pick.setName(e.target.value) }}>{service.models.map((m) => <option key={m} value={m}>{m}</option>)}<option value="">{tr('其他')}</option></select> : null
export const ModelName = ({ service, pick }: { service: Service; pick: Pick }) => pick.typed || service.models.length === 1 ? <input value={pick.name} placeholder={service.models[0]} aria-label={tr('图片模型名称')} title={tr('图片模型名称')} onChange={(e) => pick.setName(e.target.value)} /> : null

export function PictureMaker({ brain, look }: { brain: BrainConfig; look: Look }) {
  const model = brain.kind === 'openai' ? modelOf(brain) : null, service = pictureService(model)
  const [what, setWhat] = useState<Draw>('background'), [words, setWords] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [alike, setAlike] = useState(true), { scene: now } = useScene(), pick = useImageModel(service)
  const run = useRef<AbortController | null>(null), id = pick.id, clear = !!service?.clear(id)
  useEffect(() => { if (!clear) setWhat('background') }, [clear])
  if (!model || !service) return <p className="hint">{tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴图')}</p>
  const canSee = service.sees && shownCast(now).length > 0, like = canSee && alike
  const draw = async () => {
    if (run.current || !words.trim()) return
    const control = new AbortController(), scene = store.get(); run.current = control; setBusy(true); setError('')
    try {
      const upright = scene.height > scene.width, shown = like ? await castPicture(scene) : null
      if (control.signal.aborted) return
      // asked for and not to be had: said before anything is paid for
      if (like && !shown) throw new Error(tr('没拿到台上角色的画面，等角色出现后再试，或先关掉「照着台上角色的画风」'))
      const file = await drawPicture(model, { model: id, what, upright, ...(shown ? { like: shown } : {}), prompt: picturePrompt(words, what, look, { like: !!shown, cast: standing(scene), upright, most: service.most }) }, control.signal, { send: aiFetch, failed })
      const cut = what === 'sticker' ? await trimmed(file) : { file, clear: true }
      const picture = await pictureFile(cut.file), there = store.project().scenes.find((s) => s.id === scene.id)
      if (!there) throw new Error(tr('镜头已删除，请重新添加图片'))
      if (what === 'background') store.setBackground(there.id, imageBackground(picture.url), picture.key)
      else {
        const k = Math.min(there.height * .3 / picture.h, there.width * .4 / picture.w), w = picture.w * k, h = picture.h * k
        store.addImage(there.id, { id: uid(), kind: 'image', asset: picture.key, url: picture.url, name: [...words.trim()].slice(0, 20).join(''), x: Math.round((there.width - w) / 2), y: Math.round((there.height - h) / 2), w: Math.round(w), h: Math.round(h) })
        if (!cut.clear) setError(tr('这张没有透明底，已照样放到舞台上；不想要可以撤销'))
      }
    } catch (e) { if (!control.signal.aborted) setError((e as Error).message) } finally { if (run.current === control) { run.current = null; setBusy(false) } }
  }
  return <div className="picture-maker">
    {clear && <Seg value={what} options={[{ id: 'background', label: '背景' }, { id: 'sticker', label: '贴图（透明底）' }]} set={setWhat} />}
    <textarea rows={2} value={words} maxLength={600} aria-label={tr('想画什么')} placeholder={what === 'background' ? tr('比如：夜里的海边小屋，窗外有灯塔') : tr('比如：一只打瞌睡的水母')} onChange={(e) => setWords(e.target.value)} />
    {canSee && <Switch label="照着台上角色的画风" on={alike} set={setAlike} hint="台上角色的画面会一起发给服务商" />}
    <div className="row"><ModelList service={service} pick={pick} />
      {busy ? <button onClick={() => { run.current?.abort(); run.current = null; setBusy(false) }}>{tr('取消')}</button> : <button disabled={!words.trim()} onClick={() => void draw()}><ImagePlus size={14} />{tr('画一张')}</button>}</div>
    <ModelName service={service} pick={pick} />
    <p className="hint" role="status">{busy ? tr('正在画，可能要一两分钟。现在取消，服务商可能仍会收费') : <>{tr('用你的 {0} 密钥，按服务商的价格收费', tr(providerOf(model).label))}{like && <><br />{tr('台上角色的画面会一起发给服务商')}</>}</>}</p>
    {error && <p className="hint error" role="alert">{tr(error)}</p>}
  </div>
}
