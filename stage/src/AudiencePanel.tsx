import { tr } from './i18n'
import { AudienceActions } from './AudienceActions'
import { AudienceThrows } from './AudienceThrows'
import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { BilibiliAccount } from './BilibiliAccount'
import { BlivechatSetup } from './BlivechatSetup'
import type { ChatSource } from './chat/source'
import { SOURCE_IDS, SOURCES, type SourceId } from './chat/sources'
import { roomsOn } from './chat/words'
import { blockUser, chooseSource, connect, disconnect, inPlaceOf, simulate, useChat, type ChatStatus } from './danmaku'

const STATUS: Record<ChatStatus, () => string> = { off: () => tr('没连接'), connecting: () => tr('正在连接…'), on: () => tr('已连接'), error: () => tr('连接失败') }

export function AudiencePanel({ heading = true }: { heading?: boolean }) {
  const chat = useChat(), id = chat.source, source: ChatSource = SOURCES[id], room = chat.rooms[id], missing = source.missing?.() ?? null
  const busy = room.status === 'on' || room.status === 'connecting'
  /** what is typed for each platform's room, until it is connected */
  const [typed, setTyped] = useState<Partial<Record<SourceId, string>>>({}), channel = typed[id] ?? room.channel
  const [test, setTest] = useState(''), [ready, setReady] = useState(false)
  const [testOpen, setTestOpen] = useState(chat.status !== 'on')
  const send = () => { if (test.trim()) { simulate(tr("测试观众"), test); setTest('') } }
  const start = () => { connect(id, channel); setTyped((all) => ({ ...all, [id]: undefined })) }
  const shown = SOURCE_IDS.filter((one) => { const it: ChatSource = SOURCES[one]; return one === id || !it.aside || !it.missing?.() })
  const others = SOURCE_IDS.filter((one) => one !== id && chat.rooms[one].status !== 'off'), several = roomsOn(chat.rooms).length > 1, instead = busy ? undefined : inPlaceOf(id, chat.rooms)
  return <section className="section audience-panel">
    {heading && <h3>{tr("观众弹幕")}</h3>}
    <div className="seg chat-sources" role="group" aria-label={tr('直播平台')}>{shown.map((one) => <button key={one} className={one === id ? 'on' : ''} aria-pressed={one === id} title={STATUS[chat.rooms[one].status]()} onClick={() => chooseSource(one)}><i className={`chat-dot ${chat.rooms[one].status}`} aria-hidden="true" />{SOURCES[one].name}</button>)}</div>
    <div className="row">
      {source.ask && <input value={channel} placeholder={tr(source.ask)} aria-label={tr(source.ask)} onChange={(e) => { const text = e.target.value; setTyped((all) => ({ ...all, [id]: text })) }} onKeyDown={(e) => { if (e.key === 'Enter' && !missing) start() }} />}
      {busy ? <button onClick={() => disconnect(id)}>{tr("断开")}</button> : <button disabled={source.ask ? !channel.trim() || !!missing : !ready || !!missing} onClick={start}>{tr("连接")}</button>}
    </div>
    {room.status === 'on' && <p className="hint ok">{tr('已连接 {0}', source.address(room.channel))} {tr("· 只读取公开聊天")}</p>}
    {room.status === 'connecting' && <p className="hint">{room.error || tr("正在连接…")}</p>}
    {room.status === 'error' && <p className="hint error">{tr(room.error)}</p>}
    {missing && <p className="hint warn">{tr(missing)}</p>}
    {instead && <p className="hint">{tr('和 {0} 是同一个平台：连接后会断开那边，免得同一条弹幕算两次', SOURCES[instead].name)}</p>}
    {id === 'bilibili' && <BilibiliAccount />}
    {id === 'blivechat' && <BlivechatSetup on={room.status === 'on'} onReady={setReady} />}
    {others.length > 0 && <ul className="chat-rooms" aria-label={tr('其他平台')}>{others.map((one) => {
      const { status, channel, error } = chat.rooms[one], { name, address }: ChatSource = SOURCES[one]
      return <li key={one}><i className={`chat-dot ${status}`} aria-hidden="true" /><div><b>{name}</b><span>{status === 'on' ? address(channel) : error ? tr(error) : STATUS[status]()}</span></div>{status !== 'error' && <button className="link" aria-label={tr('断开 {0}', name)} onClick={() => disconnect(one)}>{tr('断开')}</button>}</li>
    })}</ul>}
    <AudienceActions />
    <AudienceThrows />
    <details className="test-chat" open={testOpen} onToggle={(e) => setTestOpen(e.currentTarget.open)}><summary><MessageSquare size={14} />{tr("试发一条弹幕")}</summary><div className="row spaced">
      <input value={test} placeholder={tr("模拟一条弹幕")} aria-label={tr("模拟一条弹幕")} onChange={(e) => setTest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send() }} />
      <button disabled={!test.trim()} onClick={send}>{tr("发送")}</button>
    </div></details>
    {chat.recent.length > 0 && <ul className="chat">{chat.recent.slice(-5).map((message) => <li key={message.id}><div><b>{message.user}{several && message.from !== 'test' && <small>{SOURCES[message.from].name}</small>}</b><span>{message.text}</span></div><button className="link" title={tr("屏蔽 ") + message.user} onClick={() => blockUser(message.user)}>{tr("屏蔽")}</button></li>)}</ul>}
    {chat.blocked.length > 0 && <details className="blocked"><summary>{tr("已屏蔽")} {chat.blocked.length} {tr("位观众")}</summary>{chat.blocked.map((user) => <button className="chip" key={user} title={tr("点击解除屏蔽")} onClick={() => blockUser(user)}>{user} ×</button>)}</details>}
  </section>
}
