// 一句话生成整套 at the top of the 直播素材 card: one line, three backdrops to pick from, then the rest of the set and six
// new scenes (kitMake.ts runs it). What it costs and what is sent where is said before anything is asked for; a way on
// after something went wrong is there only then.
import { useEffect, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { modelOf, providerOf, type BrainConfig } from './brain'
import { pictureService } from './drawPicture'
import { tr } from './i18n'
import { addLost, cancelKit, dropHeld, extrasNamed, finishKit, isDrawn, lostToDraw, putKit, redrawKit, startKit, toDraw, turned, useKit, waiting } from './kitMake'
import { ModelList, ModelName, useImageModel } from './PictureMaker'
import { useScene } from './scene'

export function KitMaker({ brain, onSettings }: { brain: BrainConfig; onSettings: () => void }) {
  const model = brain.kind === 'openai' ? modelOf(brain) : null, service = pictureService(model), pick = useImageModel(service, 'kit'), kit = useKit(), { scene } = useScene()
  const [words, setWords] = useState(''), [picked, setPicked] = useState(-1)
  useEffect(() => setPicked(-1), [kit.theme])
  if (!model || !service) return <p className="hint">{tr('用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型时，可以在这里画背景和贴纸')} <button className="link" onClick={onSettings}>{tr('去设置')}</button></p>
  const upright = scene.height > scene.width, fits = kit.upright === upright, waits = waiting(kit), busy = !!kit.step, clear = service.clear(pick.id), key = tr(providerOf(model).label)
  const some = kit.sets.some(isDrawn), chosen = isDrawn(kit.sets[picked]), left = toDraw(kit.sets[picked], pick.id, clear), again = kit.lost ? lostToDraw(kit.lost, pick.id) : 0
  const status = kit.step === 'plan' ? tr('正在构思整套…') : kit.step === 'sets' ? tr('正在画样图：已画好 {0}/{1}。现在取消，服务商可能仍会收费', kit.drawn, kit.total)
    : kit.step === 'rest' && kit.total ? tr('正在画其余的画面：已画好 {0}/{1}。现在取消，服务商可能仍会收费', kit.drawn, kit.total) : busy ? tr('正在拼成镜头…') : ''
  const cost = !some ? tr('先画 3 张，挑好后再画约 {0} 张；用你的 {1} 密钥，按服务商价格收费', clear ? 6 : 1, key) : !chosen ? tr('选一张后还要画 {0} 张图，用你的 {1} 密钥按服务商价格收费', left, key) : left ? tr('还要画 {0} 张图，用你的 {1} 密钥按服务商价格收费', left, key) : tr('这一套的图都画好了，再放一次不收费')
  const at = !some || kit.step === 'plan' || kit.step === 'sets' ? 0 : chosen || kit.step === 'rest' ? 2 : 1
  return <div className="kit-maker">
    <p className="hint">{tr('说一句话，做出闲聊、游戏、马上开播、休息、下播和封面六个镜头。你现在的镜头会留着')}</p>
    <ol className="steps">{['写一句话，先画 3 张样图', '挑一张喜欢的', '画完其余的，放进「镜头」'].map((step, i) => <li key={step} className={i === at ? 'on' : i < at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}><i>{i + 1}</i>{tr(step)}</li>)}</ol>
    <textarea rows={2} value={words} maxLength={300} aria-label={tr('一句话说说这场直播')} placeholder={tr('比如：粉色系的小卧室，晚上和大家聊天')} onChange={(e) => setWords(e.target.value)} />
    <ModelList service={service} pick={pick} />
    <ModelName service={service} pick={pick} />
    {busy ? <button className="wide" onClick={cancelKit}>{tr('取消')}</button> : <button className={`${some || kit.held.length ? '' : 'primary '}wide`} disabled={!words.trim()} onClick={() => void startKit(brain, words, pick.id)}><Wand2 size={14} />{some ? tr('重新画三张') : tr('先画 3 张样图')}</button>}
    {kit.sets.length > 0 && <div className={`kit-sets${kit.upright ? ' upright' : ''}`}>{kit.sets.map((s, i) => isDrawn(s) ? <button key={i} className={picked === i ? 'on' : ''} aria-pressed={picked === i} aria-label={tr('样图 {0}', i + 1)} disabled={busy} onClick={() => setPicked(i)}><img src={s.url} alt="" /></button>
      : <button key={i} aria-label={s ? tr('重画样图 {0}', i + 1) : tr('样图 {0}', i + 1)} disabled={!s || busy} onClick={() => void redrawKit(brain, pick.id, i)}><span>{s ? <>×<br />{tr('重画')}</> : '…'}</span></button>)}</div>}
    {!busy && kit.sets.map((s, i) => s && 'error' in s && <p key={i} className="hint error">{tr('样图 {0} 没画出来：{1}。单独重画会再收一张的费用', i + 1, tr(s.error))}</p>)}
    {!busy && waits && <div className="row"><button className="primary wide" disabled={waits.upright !== upright} onClick={() => void putKit()}>{tr('放到这个项目')}</button><button onClick={dropHeld}>{tr('不要了')}</button></div>}
    {!busy && kit.held.length > 1 && <p className="hint">{tr('还有 {0} 套画好没放，这两个按钮只管其中一套', kit.held.length)}</p>}
    {!busy && some && <button className={`${kit.held.length ? '' : 'primary '}wide`} disabled={!chosen || !fits} onClick={() => void finishKit(brain, pick.id, picked)}>{chosen ? tr('用这张做整套') : tr('先点一张样图')}</button>}
    <p className="hint" role="status">{status || <>{cost}{(!some || left > 0) && <><br />
      {service.sees ? tr('这句话会发给文字模型；选中的样图会一起发给图片服务，后面几张照着它画') : tr('这句话会发给文字模型，写好的画面描述会发给图片服务')}</>}</>}</p>
    {!service.sees && <p className="hint warn">{tr('这个服务不能照着样图画，整套会不太统一')}</p>}
    {!clear && <p className="hint">{tr('这个图片模型画不了透明底：房间会是一整张背景，里面的东西不能单独挪，也不画贴纸和礼物图')}</p>}
    {!busy && (waits && waits.upright !== upright ? <p className="hint error" role="alert">{turned(waits.upright)}</p>
      : some && !fits && <p className="hint warn">{kit.upright ? tr('这几张是竖的：在「画面」里换回 9:16 再用，或者重新画三张') : tr('这几张是横的：在「画面」里换回 16:9 再用，或者重新画三张')}</p>)}
    {kit.error && <p className="hint error" role="alert">{tr(kit.error)}</p>}
    {!busy && kit.lost && clear && <button className="wide" onClick={() => void addLost(brain, pick.id)}>{again ? tr('只补{0}（再收 {1} 张图的费用）', extrasNamed(kit.lost), again) : tr('补上{0}，不再收费', extrasNamed(kit.lost))}</button>}
  </div>
}
