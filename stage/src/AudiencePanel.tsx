import { tr } from './i18n'
import { AudienceActions } from './AudienceActions'
import { AudienceThrows } from './AudienceThrows'
import { useState } from 'react'
import { BilibiliAccount } from './BilibiliAccount'
import { BlivechatSetup } from './BlivechatSetup'
import type { ChatSource } from './chat/source'
import { SOURCE_IDS, SOURCES } from './chat/sources'
import { blockUser, chatState, chooseSource, connect, disconnect, simulate, useChat } from './danmaku'

export function AudiencePanel({ heading = true }: { heading?: boolean }) {
  const chat = useChat(), source: ChatSource = SOURCES[chat.source], missing = source.missing?.() ?? null
  const busy = chat.status === 'on' || chat.status === 'connecting'
  const [channel, setChannel] = useState(chat.channel), [test, setTest] = useState(''), [ready, setReady] = useState(false)
  const [testOpen, setTestOpen] = useState(chat.status !== 'on')
  const send = () => { if (test.trim()) { simulate(tr("测试观众"), test); setTest('') } }
  return <section className="section audience-panel">
    {heading && <h3>{tr("观众弹幕")}</h3>}
    <div className="seg chat-sources" role="group" aria-label={tr('直播平台')}>{SOURCE_IDS.filter((id) => { const it: ChatSource = SOURCES[id]; return id === chat.source || !it.aside || !it.missing?.() }).map((id) => <button key={id} className={id === chat.source ? 'on' : ''} aria-pressed={id === chat.source} disabled={busy && id !== chat.source} title={busy && id !== chat.source ? tr('先断开再换平台') : ''} onClick={() => { chooseSource(id); setChannel(chatState().channel) }}>{SOURCES[id].name}</button>)}</div>
    <div className="row">
      {source.ask && <input value={channel} placeholder={tr(source.ask)} aria-label={tr(source.ask)} onChange={(e) => setChannel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !missing) connect(chat.source, channel) }} />}
      {busy ? <button onClick={disconnect}>{tr("断开")}</button> : <button disabled={source.ask ? !channel.trim() || !!missing : !ready || !!missing} onClick={() => connect(chat.source, channel)}>{tr("连接")}</button>}
    </div>
    {chat.status === 'on' && <p className="hint ok">{tr('已连接 {0}', source.address(chat.channel))} {tr("· 只读取公开聊天")}</p>}
    {chat.status === 'connecting' && <p className="hint">{chat.error || tr("正在连接…")}</p>}
    {chat.status === 'error' && <p className="hint error">{tr(chat.error ?? '')}</p>}
    {missing && <p className="hint warn">{tr(missing)}</p>}
    {chat.source === 'bilibili' && <BilibiliAccount />}
    {chat.source === 'blivechat' && <BlivechatSetup on={chat.status === 'on'} onReady={setReady} />}
    <AudienceActions />
    <AudienceThrows />
    <details className="test-chat" open={testOpen} onToggle={(e) => setTestOpen(e.currentTarget.open)}><summary>{tr("试发一条弹幕")}</summary><div className="row spaced">
      <input value={test} placeholder={tr("模拟一条弹幕")} aria-label={tr("模拟一条弹幕")} onChange={(e) => setTest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send() }} />
      <button disabled={!test.trim()} onClick={send}>{tr("发送")}</button>
    </div></details>
    {chat.recent.length > 0 && <ul className="chat">{chat.recent.slice(-5).map((message) => <li key={message.id}><div><b>{message.user}</b><span>{message.text}</span></div><button className="link" title={tr("屏蔽 ") + message.user} onClick={() => blockUser(message.user)}>{tr("屏蔽")}</button></li>)}</ul>}
    {chat.blocked.length > 0 && <details className="blocked"><summary>{tr("已屏蔽")} {chat.blocked.length} {tr("位观众")}</summary>{chat.blocked.map((user) => <button className="chip" key={user} title={tr("点击解除屏蔽")} onClick={() => blockUser(user)}>{user} ×</button>)}</details>}
  </section>
}
