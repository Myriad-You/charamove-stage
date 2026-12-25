// The left of the console's second row: where things stand, in one tag, then the small ones beside it. Before a start the
// tag says what the start still needs and opens the 准备清单; while a session runs it says whose turn it is and how much
// of its limit is used, and opens the list of what it runs on (模型, 声音, 直播间), each a way to change it. Beside it the
// start options, the topic, the 直播间 and 公开对话 / 私聊: the scope the start would get, and the one place to choose
// private, which is offered only for 只有我 with no output on.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, Gauge, Globe, Hash, Lock, Radio, Volume2 } from 'lucide-react'
import { tr } from '../i18n'
import { brainReady, useBrainConfig, useLivLiv } from '../brain'
import { talk, useConversation } from '../conversation'
import { roomsRead } from '../chat/words'
import { useChat } from '../danmaku'
import { participants, store, useScene, type Goal } from '../scene'
import { useActiveSpeech, voiceRoute } from '../voiceApi'
import { optionsOf } from './goals'
import { startGoesOut } from './start'
import { demoFor } from '../demo'
import { Quick, PickMenu } from './Quick'
import { useChecks } from './useChecks'
import { SITE } from '../host'

/** before a start: what is still missing (the first by its name), or that it can go; its title names the model */
function ReadyTag({ goal, partner, model, onChecklist }: { goal: Goal; partner: boolean; model: string | null; onChecklist: () => void }) {
  const checks = useChecks(goal, partner), conv = useConversation()
  const todo = checks.filter((c) => c.state === 'todo'), warn = checks.find((c) => c.state === 'warn')
  const [kind, text, more] = todo.length ? ['need', tr('还差 {0} 项', todo.length), tr(todo[0].label)] as const
    : conv.error ? ['bad', tr('已停下'), ''] as const
    : warn ? ['ok', tr('可以开始'), tr(warn.detail)] as const : ['ok', tr('准备好了'), ''] as const
  return <button className={`st-tag ${kind}`} title={model ? `${tr('准备清单')} · ${model}` : tr('准备清单')} onClick={onChecklist}><i />{text}{more && <small>{more}</small>}</button>
}

/** the topic: its name (or 话题 while there is none); a click writes it there, and Enter or Esc gives the focus back */
function TopicTag() {
  const { scene } = useScene(), [writing, setWriting] = useState(false), was = useRef(''), back = useRef(false), tag = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (!writing && back.current) { back.current = false; tag.current?.focus() } }, [writing])
  if (writing) return <input className="topic topic-edit" data-owns-escape autoFocus value={scene.topic} placeholder={tr('比如：周末去哪儿玩')} aria-label={tr('话题')}
    onChange={(e) => store.set({ topic: e.target.value })} onBlur={() => setWriting(false)}
    onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') store.set({ topic: was.current }); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back.current = true; setWriting(false) } }} />
  return <Quick ref={tag} className="topic-tag" icon={<Hash size={16} />} name={scene.topic ? `${tr('话题')} · ${scene.topic}` : tr('话题')} label={scene.topic || tr('话题')} onClick={() => { was.current = scene.topic; setWriting(true) }} />
}

export function StatusLine({ goal, partner, topic, options: rows, onModel, onVoice, onAudience, onChecklist, onRealtime }: {
  goal: Goal; partner: boolean
  /** the topic has no field of its own just now */
  topic: boolean
  options?: ReactNode; onModel: () => void; onVoice: () => void; onAudience: () => void; onChecklist: () => void; onRealtime: () => void
}) {
  const { scene } = useScene(), brain = useBrainConfig(), speech = useActiveSpeech(), conv = useConversation(), chat = useChat()
  const ai = participants(scene).filter((c) => c.lines === 'ai' && !c.remote)
  const options = optionsOf(scene.talk, goal, partner)
  // the demo stays on after it has played (for 再看一次); with livliv.ai's text on, that is the model you have
  const livliv = useLivLiv()
  const model = brain.kind === 'demo' ? (livliv.text ? SITE.name : tr('演示')) : !brainReady(brain) ? null : brain.kind === 'livliv' ? SITE.name : brain.model
  // the demo's lines come with their own recorded voices
  const silent = brain.kind === 'demo' ? [] : ai.filter((c) => !c.muted && voiceRoute(c, speech) === 'none')
  // a conversation with the demo on is the demo: it counts its own lines
  const limit = (brain.kind === 'demo' && demoFor(participants(scene))?.script.lines.length) || conv.limit
  // the scope the session gets: public with any output on, and with what this start turns on itself (a 直播间, a recording)
  const goesOut = startGoesOut(goal, options)
  const scope = conv.running ? conv.scope : conv.output || goesOut ? 'public' : conv.chatScope
  const rooms = chat.status === 'on' ? roomsRead(chat.rooms) : tr('不接弹幕')
  const used = conv.mode === 'conversation' ? `${conv.turns}/${limit}` : `${conv.generations}/${conv.generationLimit}`
  const now = conv.mode === 'realtime' ? '实时通话中' : conv.paused ? '已暂停' : conv.waiting ? '轮到你' : conv.waitingAudience ? '等待弹幕' : conv.waitingInput ? '等你说话' : conv.thinking ? '正在思考' : '回应中'
  const tone = conv.paused ? 'off' : conv.waiting ? 'need' : conv.waitingAudience || conv.waitingInput ? 'ok' : 'busy'
  const says = <><i />{tr(now)}<small className="num">{used}</small></>
  return <div className="status-line" role="group" aria-label={tr('状态')}>
    {!conv.running ? <ReadyTag goal={goal} partner={partner} model={model} onChecklist={onChecklist} />
      : conv.mode === 'realtime' ? <button className={`st-tag ${tone}`} onClick={onRealtime}>{says}</button>
      : <PickMenu side="left" className={`st-tag ${tone}`} name={`${tr(now)} ${used}`} items={[
        { icon: <Bot size={15} />, label: tr('文字模型'), value: model ?? tr('需要设置'), onPick: onModel },
        ...(ai.length ? [{ icon: <Volume2 size={15} />, label: tr('声音'), value: silent.length ? tr('只有字幕') : '✓', ok: !silent.length, onPick: onVoice }] : []),
        ...(options.audience === 'live' ? [{ icon: <Radio size={15} />, label: tr('直播间'), value: rooms, onPick: onAudience }] : []),
        { icon: <Gauge size={15} />, label: tr('已经说了'), value: tr('{0} 句', used.replace('/', ' / ')) },
      ]}>{says}</PickMenu>}
    {/* what changes by itself, said to a screen reader */}
    {conv.running && <span className="sr-only" role="status">{tr(now)}</span>}
    {rows}
    {topic && <TopicTag />}
    {options.audience === 'live' && <Quick className="room-tag" icon={<Radio size={16} />} label={`${tr('直播间')} · ${rooms}`} onClick={onAudience} />}
    {/* the one place to choose private: only with no output on (OBS, a recording, 好友联播, a 直播间) */}
    <Quick className={`scope-tag ${scope}`} guard icon={scope === 'public' ? <Globe size={16} /> : <Lock size={16} />} label={tr(scope === 'public' ? '公开对话' : '私聊')} disabled={conv.running || conv.output || goesOut}
      title={tr(conv.output ? '输出开着，只用公开对话' : goesOut ? (goal === 'video' ? '录视频时只用公开对话' : '对直播间时只用公开对话') : conv.running ? '对话范围' : '切换私聊 / 公开对话')}
      onClick={() => void talk.setScope(scope === 'private' ? 'public' : 'private')} />
  </div>
}
