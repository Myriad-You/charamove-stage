// The console under the stage, two rows: what you say (as whom, or the topic) over where things stand and what a start
// needs. Before a start the field takes the topic (和角色聊天 started by you: your first line, which Enter, the button or
// holding to talk sends as the chat's start), and at the end of the second row are the microphone and the start's button;
// after the demo, watching it again or 用你的模型重来一遍 (the checklist). While a session runs the button that sends is in
// the start's place (on a phone it and the microphone are beside the field, for want of room), and the four things you do
// to it (对话记录, 跳过这句, 暂停, 结束) are in a bar of their own over the console's right end, away from what you type.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, AudioLines, Bot, CircleAlert, Info, LoaderCircle, MessagesSquare, Mic, Pause, Play, SkipForward, Square } from 'lucide-react'
import { tr } from '../i18n'
import { brainReady, useBrainConfig, useLivLiv } from '../brain'
import { talk, useConversation } from '../conversation'
import { cancel as pttCancel, clearError as pttClear, press as pttPress, release as pttRelease, setHandsFree, setStartsChat, stopHearing, usePtt } from '../ptt'
import { useRealtime } from '../realtime'
import { participants, store, useScene, type Goal } from '../scene'
import { asrReady, useActiveSpeech } from '../voiceApi'
import { StartButton, StartRows } from './StartBar'
import { optionsOf } from './goals'
import { firstLineStart } from './start'
import { Control, PickMenu } from './Quick'
import { StatusLine } from './StatusLine'

export type ConsoleProps = {
  goal: Goal; partner: boolean; optionsOpen: boolean
  onOptions: () => void; onChecklist: () => void; onStart: (firstLine?: string) => Promise<boolean>; onBlocked: (reason: string) => void; onOwnModel: () => void
  onModel: () => void; onVoice: () => void; onRoom: () => void; onRealtime: () => void; onLog: () => void
}

/** the microphone: held to talk, or hands-free, whichever is chosen beside it. Before a chat it chooses how the chat
 *  starts (你参与吗), and holding it says the first line */
function MicButton({ hear, before, model = true, choose, free, setFree }: {
  hear: boolean; before: boolean
  /** there is a model to answer: without one the start asks for it, and what was said would be lost */
  model?: boolean
  /** hands-free can be chosen here */
  choose: boolean; free: boolean; setFree: (on: boolean) => void
}) {
  const ptt = usePtt(), conv = useConversation()
  return <span className={`mic-pick${free && !before ? ' on' : ''}${ptt.phase === 'listening' && !free ? ' listening' : ''}`}>
    {free && before ? <button title={tr('直接说，停顿后自动发送')} onClick={() => setFree(false)}><AudioLines size={16} /><span className="word">{tr('免按键')}</span></button>
      : free ? <button className="handsfree on" aria-label={tr('免按键语音')} aria-pressed={true} title={tr('免按键 · Esc 关闭')} onClick={() => setFree(false)}><AudioLines size={16} /><span className="word">{tr(conv.paused ? '已暂停收音' : '免按键')}</span></button>
      : <button className={`hold mic ${ptt.phase}`} aria-label={tr('按住说话')} disabled={!hear || !model || ptt.phase === 'recognizing'} style={{ ['--level' as string]: ptt.level }}
        title={tr(ptt.phase === 'recognizing' ? '正在识别，Esc 取消' : !model ? '需要接上 AI 模型' : hear ? '也可以按住 ` 键' : '需要语音识别')}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); void pttPress() }} onPointerUp={() => void pttRelease()} onPointerCancel={pttCancel} onContextMenu={(e) => e.preventDefault()}>
        {ptt.phase === 'recognizing' ? <LoaderCircle size={16} className="spin" /> : <Mic size={16} />}<span className="word">{tr('按住说话')}</span></button>}
    {(choose || free) && <PickMenu name={tr('说话方式')} choice items={[
      { icon: <Mic size={15} />, label: tr('按住说话'), hint: tr('按住按钮或 ` 键说话'), on: !free, onPick: () => { if (free) setFree(false) } },
      { icon: <AudioLines size={15} />, label: tr('免按键'), hint: `${tr('直接说，停顿后自动发送')} · ${tr('建议戴耳机')}`, on: free, onPick: () => setFree(true) },
    ]} />}
  </span>
}

export function Console({ goal, partner, optionsOpen, onOptions, onChecklist, onStart, onBlocked, onOwnModel, onModel, onVoice, onRoom, onRealtime, onLog }: ConsoleProps) {
  const { scene } = useScene(), conv = useConversation(), ptt = usePtt(), livliv = useLivLiv(), speech = useActiveSpeech(), brain = useBrainConfig(), realtime = useRealtime()
  const hear = livliv.voice || asrReady(speech)
  useEffect(() => { if (ptt.automatic && !hear) stopHearing() }, [hear, ptt.automatic])
  const [mine, setMine] = useState(''), input = useRef<HTMLInputElement>(null), [first, setFirst] = useState('')
  const options = optionsOf(scene.talk, goal, partner), typed = brain.kind !== 'demo' && firstLineStart(goal, options)
  const start = () => {
    const line = typed ? first : ''
    void onStart(line).then((ok) => { if (ok && line) setFirst((now) => now === line ? '' : now) })
  }
  // held to talk (the button here or the ` key), your first line starts the chat as a typed one does
  const spoken = typed && !conv.running
  useEffect(() => { setStartsChat(spoken); return () => setStartsChat(false) }, [spoken])
  // Clear a preserved first line once the chat resumes after configuring a model.
  useEffect(() => { if (conv.running) setFirst('') }, [conv.running])
  useEffect(() => { if (conv.waiting) input.current?.focus() }, [conv.waiting])
  const measure = useConsoleHeight()
  const yours = participants(scene).filter((c) => c.lines === 'me')
  const as = conv.waiting ?? (yours.some((c) => c.id === conv.as) || conv.as === 'narrator' ? conv.as : yours[0]?.id ?? 'narrator')
  const send = async () => { const text = mine; if (await talk.say(text) !== false) setMine((now) => now === text ? '' : now) }
  const live = conv.running && conv.mode === 'live', inRealtime = conv.running && conv.mode === 'realtime'
  const status = (topic: boolean, rows?: ReactNode) => <StatusLine goal={goal} partner={partner} topic={topic} options={rows} onModel={onModel} onVoice={onVoice} onAudience={live ? onRoom : onOptions} onChecklist={onChecklist} onRealtime={onRealtime} />
  const error = conv.error || ptt.error
  const errors = <>
    {error && <p className="talk-err" role="alert"><CircleAlert size={14} /><span>{error}</span></p>}
    {/* why a chat or a 对谈 stopped by itself (its limit; on AIRI, its character or its model changed); the 直播间 and
        call cards say why theirs stopped */}
    {!conv.running && !error && conv.ended && (conv.mode === 'chat' || conv.mode === 'conversation') && <p className="talk-err talk-note" role="status"><Info size={14} /><span>{conv.ended}</span></p>}
    {conv.storageError && <p className="talk-err" role="alert"><CircleAlert size={14} /><span>{conv.storageError}</span></p>}
  </>
  const listening = ptt.phase === 'listening' && !ptt.automatic
  if (!conv.running) return <div className="console next" ref={measure} onPointerDown={(e) => e.stopPropagation()}>
    <div className={`console-card${listening ? ' hearing' : ''}`}>
      {errors}
      <div className="say-line">
        {typed ? <input className="first-line" value={first} placeholder={tr('说点什么…')} aria-label={tr('你说的话')} onChange={(e) => setFirst(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && first.trim()) start() }} />
          : <label className="topic-line"><span>{tr('话题')}</span><input className="topic" value={scene.topic} placeholder={tr('比如：周末去哪儿玩')} aria-label={tr('话题')} onChange={(e) => store.set({ topic: e.target.value })} /></label>}
        {/* push to talk (the ` key) before a start: what it is doing, and a way to end it */}
        {ptt.phase !== 'idle' && <p className="handsfree-status" role="status">{tr(ptt.phase === 'listening' ? '正在听…' : ptt.phase === 'opening' ? '正在打开麦克风…' : '正在识别…')}
          <button onClick={ptt.phase === 'listening' ? () => void pttRelease() : pttCancel}>{tr(ptt.phase === 'listening' ? '结束语音输入' : '取消')}</button></p>}
      </div>
      <div className="state-line">
        {status(typed, brain.kind !== 'demo' && <StartRows goal={goal} partner={partner} open={optionsOpen} onToggle={onOptions} />)}
        <div className="go">
          <Control free icon={<MessagesSquare size={16} />} label={tr('记录')} name={tr('对话记录')} badge={conv.lines.length} onClick={onLog} />
          {typed && <MicButton hear={hear} before model={brainReady(brain)} choose={hear} free={options.you === 'handsfree'} setFree={(on) => store.setTalk({ ...options, you: on ? 'handsfree' : 'hold' })} />}
          {brain.kind === 'demo' ? <>
            {/* after the demo: the same characters, with a model of one's own (its form, then the checklist and its start) */}
            <button className="demo-own-model" aria-label={tr('用你的模型重来一遍')} title={tr('用你的模型重来一遍')} onClick={onOwnModel}><Bot size={16} /><span>{tr('用你的模型重来一遍')}</span></button>
            <button className="primary" onClick={() => talk.start()}><Play size={16} />{tr('再看一次')}</button>
          </> : <StartButton goal={goal} partner={partner} onStart={start} onBlocked={onBlocked} onCall={goal === 'chat' ? onRealtime : undefined} />}
        </div>
      </div>
    </div>
  </div>
  const connecting = inRealtime && realtime.phase === 'connecting', closed = inRealtime && (connecting || conv.paused)
  const room = ['记录', ...(inRealtime ? [] : ['跳过', '不说']), '暂停', '继续', '结束'].map((n) => tr(n)).join('\n')
  return <div className="console next running" ref={measure} onPointerDown={(e) => e.stopPropagation()}>
    {/* what went wrong stands beside the controls, which stay where they are */}
    <div className="over">{errors}<div className="controls" role="group" aria-label={tr('控制')}>
      <Control room={room} free icon={<MessagesSquare size={16} />} label={tr('记录')} name={tr('对话记录')} badge={conv.lines.length} onClick={onLog} />
      {!inRealtime && (conv.waiting ? <Control room={room} key="skip" icon={<SkipForward size={16} />} label={tr('不说')} names={[tr('跳过')]} name={tr('这次不说')} onClick={talk.skip} />
        : <Control room={room} key="skip" icon={<SkipForward size={16} />} label={tr('跳过')} names={[tr('不说')]} name={tr('跳过这句')} onClick={talk.next} />)}
      {conv.paused ? <Control room={room} key="pause" tone="go" icon={<Play size={16} />} label={tr('继续')} names={[tr('暂停')]} name={tr('继续')} disabled={connecting} onClick={talk.resume} />
        : <Control room={room} key="pause" icon={<Pause size={16} />} label={tr('暂停')} names={[tr('继续')]} name={tr('暂停')} disabled={connecting} onClick={talk.pause} />}
      <Control room={room} tone="end" icon={<Square size={16} />} label={tr('结束')} name={tr('结束')} onClick={() => { pttCancel(); talk.stop() }} />
    </div></div>
    <div className={`console-card on${conv.waiting ? ' waiting' : ''}${listening ? ' hearing' : ''}`}>
      <div className="say-line">
        {(yours.length > 0 || conv.mode === 'conversation') && <select className="as" value={as} aria-label={tr('以谁的身份说')} disabled={!!conv.waiting} onChange={(e) => talk.setAs(e.target.value)}>
          {yours.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="narrator">{tr('旁白')}</option>
        </select>}
        <input ref={input} value={mine} disabled={closed} aria-label={tr('你说的话')} placeholder={tr(ptt.phase === 'listening' ? ptt.automatic ? '正在听，停顿后自动发送' : '正在听，松开就说出去' : ptt.phase === 'recognizing' ? '正在识别…' : conv.waiting ? '轮到你了' : '说点什么…')} onChange={(e) => { setMine(e.target.value); pttClear() }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send() }} />
      </div>
      {/* the topic stays at hand: the next line is made with it (a call takes it when it starts) */}
      <div className="state-line">{status(!inRealtime)}</div>
      <div className="say-keys">
        {/* a call listens by itself */}
        {!inRealtime && <MicButton hear={hear} before={false} choose={hear && conv.mode !== 'conversation'} free={ptt.automatic} setFree={(on) => void setHandsFree(on)} />}
        <button className="send" title={tr('说')} aria-label={tr('说')} disabled={!mine.trim() || closed} onClick={() => void send()}><ArrowUp size={16} /></button>
      </div>
    </div>
  </div>
}

/** the console's height as --console-h, for what sits above it on a phone: the character sheet and the cards */
function useConsoleHeight() {
  const watch = useRef<ResizeObserver | null>(null)
  return useCallback((el: HTMLDivElement | null) => {
    watch.current?.disconnect(); watch.current = null
    if (!el || typeof ResizeObserver === 'undefined') return
    watch.current = new ResizeObserver(() => document.documentElement.style.setProperty('--console-h', `${Math.ceil(el.getBoundingClientRect().height)}px`))
    watch.current.observe(el)
  }, [])
}
