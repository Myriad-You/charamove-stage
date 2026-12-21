// 一句话生成整套 at the top of the 直播素材 card: one line, three backdrops to pick from, then the rest of the set and four
// new scenes (kitMake.ts runs it). What it costs and what is sent where is said before anything is asked for.
import { useEffect, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { modelOf, providerOf, type BrainConfig } from './brain'
import { pictureService } from './drawPicture'
import { tr } from './i18n'
import { cancelKit, finishKit, startKit, useKit } from './kitMake'
import { ModelList, ModelName, useImageModel } from './PictureMaker'
import { useScene } from './scene'

export function KitMaker({ brain, onSettings }: { brain: BrainConfig; onSettings: () => void }) {
  const model = brain.kind === 'openai' ? modelOf(brain) : null, service = pictureService(model), pick = useImageModel(service), kit = useKit(), { scene } = useScene()
  const [words, setWords] = useState(''), [picked, setPicked] = useState(-1)
  useEffect(() => setPicked(-1), [kit.theme])
  if (!model || !service) return <p className="hint">{tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴图')} <button className="link" onClick={onSettings}>{tr('去设置')}</button></p>
  const upright = scene.height > scene.width, busy = !!kit.step, stickers = service.clear(pick.id), start = () => { if (words.trim() && !busy && !upright) void startKit(brain, words, pick.id) }
  const status = kit.step === 'plan' ? tr('正在构思整套…') : kit.step === 'sets' ? tr('正在画定调画面：已画好 {0}/{1}。现在取消，服务商可能仍会收费', kit.drawn, kit.total)
    : kit.step === 'rest' ? tr('正在画其余的画面：已画好 {0}/{1}。现在取消，服务商可能仍会收费', kit.drawn, kit.total) : kit.step === 'put' ? tr('正在拼成镜头…') : ''
  return <div className="kit-maker">
    <textarea rows={2} value={words} maxLength={300} aria-label={tr('一句话说说这场直播')} placeholder={tr('比如：粉色系的小卧室，晚上和大家聊天')} onChange={(e) => setWords(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); start() } }} />
    <div className="row"><ModelList service={service} pick={pick} />
      {busy ? <button onClick={cancelKit}>{tr('取消')}</button> : <button disabled={!words.trim() || upright} onClick={start}><Wand2 size={14} />{tr('生成定调画面')}</button>}</div>
    <ModelName service={service} pick={pick} />
    {kit.sets.length > 0 && <div className="kit-sets">{kit.sets.map((s, i) => <button key={i} className={picked === i ? 'on' : ''} aria-pressed={picked === i} aria-label={tr('定调画面 {0}', i + 1)} disabled={!s || busy} onClick={() => setPicked(i)}>
      {s ? <img src={s.url} alt="" /> : <span>{kit.step === 'sets' ? '…' : '×'}</span>}</button>)}</div>}
    {!busy && kit.sets.some(Boolean) && <button className="primary wide" disabled={!kit.sets[picked] || upright} onClick={() => void finishKit(brain, pick.id, picked)}>{kit.sets[picked] ? tr('用这张做整套') : tr('先点一张定调画面')}</button>}
    <p className="hint" role="status">{status || <>{tr('大约画 {0} 张图，用你的 {1} 密钥按服务商价格收费', stickers ? 5 : 4, tr(providerOf(model).label))}<br />
      {service.sees ? tr('这句话会发给文字模型；选中的定调画面会一起发给图片服务，后面几张照着它画') : tr('这句话会发给文字模型，写好的画面描述会发给图片服务')}</>}</p>
    {!service.sees && <p className="hint warn">{tr('这个服务不能照着定调画面画，整套会不太统一')}</p>}
    {!stickers && <p className="hint">{tr('这个图片模型画不了透明底，这次不画贴纸')}</p>}
    {upright && <p className="hint warn">{tr('竖屏舞台还不能生成整套：先在「画面」里换成 16:9')}</p>}
    {kit.error && <p className="hint error" role="alert">{tr(kit.error)}</p>}
  </div>
}
