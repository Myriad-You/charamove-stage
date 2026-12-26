// 录制: the top bar's button and its card (what to record, the video being made, saving it).
import { useEffect, useState } from 'react'
import { CircleAlert, ExternalLink, Volume2, VolumeX, X } from 'lucide-react'
import { useBrainConfig } from '../brain'
import { useConversation } from '../conversation'
import { busGain, useMixer } from '../mixer'
import { participants, useScene, type CharacterItem } from '../scene'
import { useAccount } from '../livliv'
import { rec, recording, takeLimit, useRecording } from '../recording'
import { useActiveSpeech, voiceRoute } from '../voiceApi'
import { demoFor } from '../demo'
import { actors } from '../actors'
import { useRemoteSounds } from '../collab/streams'
import { tr } from '../i18n'
import { features } from '../core/platform'
import { needsModel } from './goals'
import { modelNow } from './start'

/** minutes and seconds since `from` (performance.now), ticking */
export function Clock({ from }: { from: number }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((performance.now() - from) / 1000))
  return <span className="num">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
}

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`

/** 录制: idle it opens the card; while recording it shows the time and stops; then how far the video is */
export function RecordButton({ on, toggle }: { on: boolean; toggle: () => void }) {
  const r = useRecording()
  if (r.phase === 'recording') {
    return <><button className="rec live" title={tr("停止录制，做成视频")} onClick={() => { void rec.stop(); if (!on) toggle() }}><i className="rec-dot" /><Clock from={r.started} />{tr("停止")}</button>{r.error && <button className="icon danger" aria-label={tr("检查录音声音")} title={r.error} onClick={toggle}><CircleAlert size={16} /></button>}</>
  }
  return (
    <button className={`rec${r.phase === 'making' || r.phase === 'done' ? ' news' : ''}${on ? ' on' : ''}`} title={tr("把整张舞台录成视频")} onClick={toggle}>
      <i className="rec-dot" />
      {r.phase === 'making' ? <span className="num">{tr("做视频")} {Math.round(r.progress * 100)}%</span> : r.phase === 'done' ? tr("视频好了") : tr("录制")}
    </button>
  )
}

/** the finished video, to watch before saving it */
function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])
  return url ? <video className="made-video" src={url} controls playsInline /> : null
}

/** what to record, then the video being made, then saving it */
export function RecordCard({ onClose, onVoices, onModel }: { onClose: () => void; onVoices: () => void; onModel: () => void }) {
  const r = useRecording(), { scene } = useScene(), conv = useConversation(), speech = useActiveSpeech(), brain = useBrainConfig(), sounds = useRemoteSounds()
  useMixer(); useAccount()  // what can be heard changes with the account (and, on livliv.ai, how long a take may run)
  const most = takeLimit()
  const [mic, setMic] = useState(false), [withTalk, setWithTalk] = useState(true)
  const voiced = participants(scene).filter((c) => c.lines === 'ai' || (c.lines === 'me' && c.readAloud))
  // the demo's lines are recordings, whatever the voice settings say
  const demo = brain.kind === 'demo' && !!demoFor(participants(scene))
  // (muted or turned down to nothing, on its own or in the mixer, says nothing at all)
  const quiet = (c: CharacterItem, bus: 'characters' | 'friends' = 'characters') => c.muted ? tr("已静音") : busGain(bus) === 0 ? tr("调音台里静音了") : c.tuning.volume === 0 ? tr("音量是 0") : ''
  const heard = (c: (typeof voiced)[number]) => { if (quiet(c)) return false; const v = voiceRoute(c, speech); return !!actors.get(c.id)?.liveAudio || demo || v === 'api' || v === 'livliv' }
  // a friend in 好友联播 is recorded as you hear them (tape.ts), whoever performs here
  const friends = sounds.map((sound) => { const c = scene.items.find((i): i is CharacterItem => i.kind === 'character' && i.remote?.peer === sound.id); return { id: sound.id, name: c?.remote?.person || c?.name || tr("好友"), off: sound.volume > 0 ? '' : (c ? quiet(c, 'friends') : busGain('friends') === 0 && tr("调音台里静音了")) || tr("已静音") } })
  // nobody's voice can be recorded (system speech can't): the button says so, the characters' rows lead to the voices
  const silent = voiced.length + friends.length > 0 && !voiced.some(heard) && friends.every((f) => f.off) && !mic
  const talks = withTalk && !conv.running && voiced.some((c) => c.lines === 'ai')
  // the characters would start talking with no model to think with: the model first, then the recording (a card
  // never opens over a recording that is going on)
  const modelFirst = talks && needsModel({ session: 'conversation', record: true, handsFree: false }, modelNow())
  return (
    <div className="card popover record" onPointerDown={(e) => e.stopPropagation()}>
      <header><span className="title">{tr("录制")}</span><button className="icon" data-close="true" aria-label={tr("关闭")} onClick={onClose}><X size={16} /></button></header>
      {(r.phase === 'recording' || r.phase === 'making' || r.phase === 'done') && r.error && <p className="error" role="alert">{r.error}</p>}
      {(r.phase === 'idle' || r.phase === 'starting') && <>
        <p className="hint num record-spec">{[`${scene.width} × ${scene.height}`, '30 fps', 'MP4',
          ...(features.host === 'site' ? [most.seconds < 60 ? tr("最长 {0} 秒", most.seconds) : tr("最长 {0} 分钟", Math.round(most.seconds / 60)), ...(most.mark ? [tr("LivLiv 标记")] : [])] : [])].join(' · ')}</p>
        {scene.background === 'transparent' && <p className="hint">{tr("透明背景会录成绿幕")}</p>}
        {features.host === 'site' && most.mark && <p className="hint"><a href="/pricing" target="_blank" rel="noopener">{tr("会员录 5 分钟，没有标记")}<ExternalLink size={11} /></a></p>}
        {voiced.length + friends.length > 0 && <ul className="record-voices" aria-label={tr("谁的声音录得进去")}>
          {voiced.map((c) => heard(c)
            ? <li key={c.id}><Volume2 size={14} /><div><b>{c.name}</b><span>{tr("声音会录进视频")}</span></div></li>
            : <li key={c.id} className="off"><VolumeX size={14} /><div><b>{c.name}</b><span>{quiet(c) || (voiceRoute(c, speech) === 'none' ? tr("没有声音") : tr("系统朗读录不进视频"))}</span></div>{!quiet(c) && <button className="link" aria-label={tr("设置 {0} 的声音", c.name)} onClick={onVoices}>{tr("设置声音")}</button>}</li>)}
          {friends.map((f) => <li key={f.id} className={f.off ? 'off' : undefined}>{f.off ? <VolumeX size={14} /> : <Volume2 size={14} />}<div><b>{f.name}</b><span>{f.off || tr("声音会录进视频")}</span></div></li>)}
        </ul>}
        {/* (they are talking already: nothing to start) */}
        {!conv.running && voiced.some((c) => c.lines === 'ai') && <label className="switch"><span>{tr("同时开始对话")}</span><input type="checkbox" checked={withTalk} onChange={(e) => setWithTalk(e.target.checked)} /><i /></label>}
        <label className="switch" title={tr("建议戴耳机")}><span>{tr("录进麦克风")}</span><input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} /><i /></label>
        <div className="row end">
          {modelFirst
            ? <button className="primary" onClick={onModel}>{tr('设置模型')}</button>
            : <button className="primary" disabled={r.phase === 'starting'} onClick={() => void rec.start({ mic, talk: talks }).then(() => { if (recording().phase !== 'error') onClose() })}><i className="rec-dot" />{silent ? tr("录无声视频") : tr("开始录制")}</button>}
        </div>
      </>}
      {r.phase === 'recording' && <div className="row end recording">
        <span className="big-clock"><i className="rec-dot" /><Clock from={r.started} /></span>
        <button className="rec live" onClick={() => void rec.stop()}>{tr("停止")}</button>
      </div>}
      {r.phase === 'making' && <>
        <div className="progress"><i style={{ width: `${Math.round(r.progress * 100)}%` }} /></div>
        <div className="row end"><span className="hint num">{tr("做视频")} {Math.round(r.progress * 100)}%</span><button onClick={rec.cancel}>{tr("取消")}</button></div>
      </>}
      {r.phase === 'done' && r.made && <>
        <Preview file={r.made.file} />
        <p className="made"><b>{r.made.file.name}</b><span className="num">{Math.floor(r.made.seconds / 60)}:{String(Math.round(r.made.seconds % 60)).padStart(2, '0')} · {mb(r.made.file.size)}</span></p>
        {(r.made.missing.sounds > 0 || r.made.missing.pictures > 0) && <div className="chips">
          {r.made.missing.sounds > 0 && <span className="chip warn">{tr("缺了 {0} 段声音", r.made.missing.sounds)}</span>}
          {r.made.missing.pictures > 0 && <span className="chip warn">{tr("缺了 {0} 张图片", r.made.missing.pictures)}</span>}
        </div>}
        <div className="row end">
          <button onClick={rec.reset}>{tr("再录一段")}</button>
          <button className="primary" onClick={rec.save}>{tr("存到电脑")}</button>
        </div>
      </>}
      {r.phase === 'error' && <>
        <p className="hint error">{tr(r.error ?? '')}</p>
        <div className="row end"><button onClick={rec.reset}>{tr("知道了")}</button>{r.retry && <button className="primary" onClick={() => void rec.retry()}>{tr("重新做视频")}</button>}</div>
      </>}
    </div>
  )
}
