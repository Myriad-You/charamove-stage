// 画一张 in the 直播素材 card: a background or a sticker drawn by the streamer's own image model, put straight on the stage
// (undone as any change), so a picture that was paid for isn't lost with the card.
import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { imageBackground, pictureFile } from './assets'
import { aiFetch, failed, modelOf, providerOf, type BrainConfig } from './brain'
import { Seg } from './controls'
import { tr } from './i18n'
import { drawPicture, picturePrompt, pictureService, type Draw } from './drawPicture'
import { store, uid } from './scene'
import type { Look } from './widgets'

export function PictureMaker({ brain, look }: { brain: BrainConfig; look: Look }) {
  const model = brain.kind === 'openai' ? modelOf(brain) : null, service = pictureService(model)
  const [what, setWhat] = useState<Draw>('background'), [words, setWords] = useState(''), [name, setName] = useState(service?.model ?? ''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const run = useRef<AbortController | null>(null)
  useEffect(() => { setName(service?.model ?? ''); if (!service?.clear) setWhat('background') }, [service])
  if (!model || !service) return <p className="hint">{tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴图')}</p>
  const draw = async () => {
    if (run.current || !words.trim()) return
    const control = new AbortController(), scene = store.get(); run.current = control; setBusy(true); setError('')
    try {
      const file = await drawPicture(model, { model: name.trim() || service.model, what, upright: scene.height > scene.width, prompt: picturePrompt(words, what, look) }, control.signal, { send: aiFetch, failed })
      const picture = await pictureFile(file), there = store.project().scenes.find((s) => s.id === scene.id)
      if (!there) throw new Error(tr('镜头已删除，请重新添加图片'))
      if (what === 'background') store.setBackground(there.id, imageBackground(picture.url), picture.key)
      else {
        const h = there.height * .3, w = h * picture.w / picture.h
        store.addImage(there.id, { id: uid(), kind: 'image', asset: picture.key, url: picture.url, name: [...words.trim()].slice(0, 20).join(''), x: Math.round((there.width - w) / 2), y: Math.round((there.height - h) / 2), w: Math.round(w), h: Math.round(h) })
      }
    } catch (e) { if (!control.signal.aborted) setError((e as Error).message) } finally { if (run.current === control) { run.current = null; setBusy(false) } }
  }
  return <div className="picture-maker">
    {service.clear && <Seg value={what} options={[{ id: 'background', label: '背景' }, { id: 'sticker', label: '贴图（透明底）' }]} set={setWhat} />}
    <textarea rows={2} value={words} maxLength={600} aria-label={tr('想画什么')} placeholder={what === 'background' ? tr('比如：夜里的海边小屋，窗外有灯塔') : tr('比如：一只打瞌睡的水母')} onChange={(e) => setWords(e.target.value)} />
    <div className="row"><input value={name} aria-label={tr('图片模型')} title={tr('图片模型')} onChange={(e) => setName(e.target.value)} />
      {busy ? <button onClick={() => { run.current?.abort(); run.current = null; setBusy(false) }}>{tr('取消')}</button> : <button disabled={!words.trim()} onClick={() => void draw()}><ImagePlus size={14} />{tr('画一张')}</button>}</div>
    <p className="hint" role="status">{busy ? tr('正在画，可能要一两分钟。现在取消，服务商可能仍会收费') : tr('用你的 {0} 密钥，按服务商的价格收费', tr(providerOf(model).label))}</p>
    {error && <p className="hint error" role="alert">{tr(error)}</p>}
  </div>
}
