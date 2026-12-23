// 画一张 in the 直播素材 card: a background or a sticker drawn by the streamer's own image model, put straight on the stage
// (undone as any change). pictureMake.ts runs it.
import { useEffect, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { modelOf, providerOf, type BrainConfig } from './brain'
import { Seg, Switch } from './controls'
import { tr } from './i18n'
import { pictureService, type Draw } from './drawPicture'
import { cancelPicture, makePicture, placeHeld, useMaking } from './pictureMake'
import { useScene } from './scene'
import { shownCast } from './stagePicture'
import type { Look } from './widgets'

type Service = NonNullable<ReturnType<typeof pictureService>>
type Named = { service: Service | null; name: string; typed: boolean }
const kept = new Map<string, Named>()
/** which of the service's image models: one it offers, the first unless another is picked, or any other by name. Kept
 *  while the page is open, for each of the makers (`who`): what was drawn with it isn't drawn again with another */
export function useImageModel(service: Service | null, who: string) {
  const [, changed] = useState(0)
  const now = (): Named => { const k = kept.get(who); return k && k.service === service ? k : { service, name: service?.models[0] ?? '', typed: false } }
  const put = (patch: Partial<Named>) => { kept.set(who, { ...now(), ...patch }); changed((n) => n + 1) }
  const { name, typed } = now()
  return { id: name.trim() || (service?.models[0] ?? ''), name, typed, setName: (name: string) => put({ name }), setTyped: (typed: boolean) => put({ typed }) }
}
type Pick = ReturnType<typeof useImageModel>
export const ModelList = ({ service, pick }: { service: Service; pick: Pick }) => service.models.length > 1 ? <label className="model-pick"><span>{tr('图片模型')}</span><select aria-label={tr('图片模型')} title={tr('图片模型')} value={pick.typed ? '' : pick.id} onChange={(e) => { pick.setTyped(!e.target.value); pick.setName(e.target.value) }}>{service.models.map((m) => <option key={m} value={m}>{m}</option>)}<option value="">{tr('其他')}</option></select></label> : null
export const ModelName = ({ service, pick }: { service: Service; pick: Pick }) => pick.typed || service.models.length === 1 ? <input value={pick.name} placeholder={service.models[0]} aria-label={tr('图片模型名称')} title={tr('图片模型名称')} onChange={(e) => pick.setName(e.target.value)} /> : null

export function PictureMaker({ brain, look, onSettings }: { brain: BrainConfig; look: Look; onSettings: () => void }) {
  const model = brain.kind === 'openai' ? modelOf(brain) : null, service = pictureService(model)
  const [what, setWhat] = useState<Draw>('background'), [words, setWords] = useState(''), { busy, error, held } = useMaking()
  const [alike, setAlike] = useState(true), { scene: now } = useScene(), pick = useImageModel(service, 'picture'), clear = !!service?.clear(pick.id)
  useEffect(() => { if (!clear) setWhat('background') }, [clear])
  if (!model || !service) return <p className="hint">{tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴纸')} <button className="link" onClick={onSettings}>{tr('去设置')}</button></p>
  const canSee = service.sees && shownCast(now).length > 0, like = canSee && alike
  return <div className="picture-maker">
    <p className="hint">{what === 'background' ? tr('画好直接换成当前镜头的背景，不满意可以撤销') : tr('画好直接放到当前镜头上，可以拖动、改大小')}</p>
    {clear && <Seg value={what} options={[{ id: 'background', label: '背景' }, { id: 'sticker', label: '贴纸（透明底）' }]} set={setWhat} />}
    <textarea rows={2} value={words} maxLength={600} aria-label={tr('想画什么')} placeholder={what === 'background' ? tr('比如：夜里的海边小屋，窗外有灯塔') : tr('比如：一只打瞌睡的水母')} onChange={(e) => setWords(e.target.value)} />
    {canSee && <Switch label="照着台上角色的画风" on={alike} set={setAlike} hint="台上角色的画面会一起发给服务商" />}
    <ModelList service={service} pick={pick} />
    <ModelName service={service} pick={pick} />
    {busy ? <button className="wide" onClick={cancelPicture}>{tr('取消')}</button> : <button className="primary wide" disabled={!words.trim()} onClick={() => void makePicture(model, { model: pick.id, what, words, look, like })}><ImagePlus size={14} />{tr('画一张')}</button>}
    <p className="hint" role="status">{busy ? tr('正在画，可能要一两分钟。现在取消，服务商可能仍会收费') : <>{tr('用你的 {0} 密钥，按服务商的价格收费', tr(providerOf(model).label))}{like && <><br />{tr('台上角色的画面会一起发给服务商')}</>}</>}</p>
    {error && <p className="hint error" role="alert">{tr(error)}</p>}
    {held && <button className="wide" onClick={placeHeld}>{held.what === 'background' ? tr('设为当前镜头的背景') : tr('放到当前镜头')}</button>}
  </div>
}
