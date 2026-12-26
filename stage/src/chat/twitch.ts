import { tr } from '../i18n'
// Twitch's public chat, read without signing in: IRC over a WebSocket, as an anonymous viewer.
import type { ChatSink, ChatSource } from './source'

// IRC tags (twitch.tv/tags): key=value;…, with \s \: \\ \r \n standing for what they replace
const tagsOf = (raw: string | undefined) => new Map((raw ?? '').split(';').filter(Boolean).map((kv) => {
  const at = kv.indexOf('='), key = at < 0 ? kv : kv.slice(0, at), value = at < 0 ? '' : kv.slice(at + 1)
  return [key, value.replace(/\\(.)/g, (_, c: string) => ({ s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' } as Record<string, string>)[c] ?? c)]
}))
/** a cheer or subscription from another channel of a Shared Chat session: seen here, given there */
const elsewhere = (tags: Map<string, string>) => !!tags.get('source-room-id') && !!tags.get('room-id') && tags.get('source-room-id') !== tags.get('room-id')

function open(channel: string, sink: ChatSink) {
  // a bundle of gifts (submysterygift, N) is followed by N notices of one gift each (subgift): counted once, as the bundle.
  // Known by the bundle's id when they carry it, else by the giver, for two minutes
  const bundles = new Map<string, { left: number; at: number }>()
  function partOfBundle(tags: Map<string, string>, now: number) {
    for (const [key, b] of bundles) if (now - b.at > 120_000 || b.left <= 0) bundles.delete(key)
    const bundle = tags.get('msg-param-community-gift-id'), giver = tags.get('login')
    const b = (bundle && bundles.get('id:' + bundle)) || (giver && bundles.get('by:' + giver))
    if (!b) return false
    b.left--
    return true
  }
  function notice(tags: Map<string, string>) {
    if (elsewhere(tags)) return
    const kind = tags.get('msg-id'), user = tags.get('display-name') || tags.get('login') || '', id = tags.get('id'), now = Date.now()
    if (kind === 'sub' || kind === 'resub') sink.given(user, { kind: 'sub' }, id)
    else if (kind === 'submysterygift') {
      const count = Math.max(1, Math.min(100, Number(tags.get('msg-param-mass-gift-count')) || 1)), entry = { left: count, at: now }
      const bundle = tags.get('msg-param-community-gift-id'), giver = tags.get('login')
      if (bundle) bundles.set('id:' + bundle, entry)
      if (giver) bundles.set('by:' + giver, entry)
      sink.given(user, { kind: 'gift', count }, id)
    } else if (kind === 'subgift' && !partOfBundle(tags, now)) sink.given(user, { kind: 'gift', count: 1 }, id)
  }
  let ws: WebSocket | null = null, closed = false
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  function connect(attempt: number) {
    if (closed) return
    const socket = new WebSocket('wss://irc-ws.chat.twitch.tv:443')
    ws = socket
    socket.onopen = () => {
      if (ws !== socket) return
      // commands: subscriptions and gifts (USERNOTICE); tags: who, the message's id, the Bits of a cheer
      socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands'); socket.send('PASS SCHMOOPIIE')
      socket.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)))
      socket.send('JOIN #' + channel)
    }
    socket.onmessage = (event) => {
      if (ws !== socket) return
      for (const line of String(event.data).split('\r\n')) {
        if (line.startsWith('PING')) { socket.send(line.replace('PING', 'PONG')); continue }
        if (/^(?:@\S+ )?(?::\S+ )?RECONNECT\b/.test(line)) { socket.close(); continue }
        if (/ 366 /.test(line) || / JOIN #/.test(line)) { attempt = 0; sink.on() }
        const match = line.match(/^(?:@(\S+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :(.*)$/)
        if (match) {
          const name = match[1]?.match(/(?:^|;)display-name=([^;]*)/)?.[1] || match[2]
          const id = match[1]?.match(/(?:^|;)id=([^;]*)/)?.[1]
          const tags = tagsOf(match[1]), bits = Number(tags.get('bits'))
          if (bits > 0 && !elsewhere(tags)) sink.given(name, { kind: 'cheer', bits: Math.min(bits, 1_000_000) }, id)
          sink.said(name, match[3], id)
          continue
        }
        const user = line.match(/^(?:@(\S+) )?:\S+ USERNOTICE #\S+/)
        if (user) notice(tagsOf(user[1]))
      }
    }
    socket.onerror = () => { if (ws === socket) sink.trouble(tr("连接中断，正在重试")) }
    socket.onclose = () => {
      if (ws !== socket) return
      ws = null
      // tried again until it is back or you disconnect (a network drop ends nothing): 2, 4, 8 … s, at most a minute apart
      const delay = Math.min(60_000, 2000 * 2 ** attempt)
      sink.retrying(tr("连接中断，") + delay / 1000 + tr(" 秒后重试"))
      retryTimer = setTimeout(() => connect(attempt + 1), delay)
    }
  }
  connect(0)
  return () => {
    closed = true; clearTimeout(retryTimer)
    const socket = ws; ws = null; socket?.close()
  }
}

export const twitch: ChatSource = {
  name: 'Twitch',
  key: 'livliv-stage:twitch',
  ask: 'Twitch 频道名',
  wrong: '频道名不对：请输入 twitch.tv/ 后面的频道名',
  giving: {
    about: '观众 Cheer、订阅或发口令时，小道具会飞向角色，角色会有反应',
    first: '先连接 Twitch：连上以后才收得到 Cheer 和订阅',
    cheer: { name: 'Cheer（Bits）', each: '每多少 Bits', rule: 'Cheer 每 {0} Bits 投喂 {1} 个', tried: '模拟 {0} Bits Cheer：已投喂 {1} 个' },
    sub: { name: '订阅 / 续订', rule: '订阅投喂 {0} 个', tried: '模拟一次订阅：已投喂 {0} 个' },
    gift: { name: '送订阅', rule: '送订阅每份投喂 {0} 个', tried: '模拟送 {0} 份订阅：已投喂 {1} 个' },
  },
  address: (channel) => `twitch.tv/${channel}`,
  room(typed) {
    const name = typed.trim().toLowerCase().replace(/^#|^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/\/.*$/, '')
    return /^[a-z0-9_]{3,25}$/.test(name) ? name : null
  },
  open,
}
