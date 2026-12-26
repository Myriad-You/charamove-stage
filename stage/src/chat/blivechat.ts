import { tr } from '../i18n'
// A Bilibili live room read through blivechat, a program of the streamer's that Stage is a plugin of
// (desktop/src/blivechat.ts): the room is the one open there, chosen with the streamer's identity code.
import type { BlivechatEvent } from '../../../protocol/src/blivechat'
import { GIVING, heard } from './bilibili'
import type { ChatSink, ChatSource } from './source'

/** the app's side; undefined in a browser, and in a desktop build from before it */
export const bridge = () => typeof window === 'undefined' ? undefined : window.livlivDesktop?.blivechat

const WAITING: Record<Extract<BlivechatEvent, { type: 'waiting' }>['why'], () => string> = {
  closed: () => tr('等待 blivechat 启动…'),
  'no-room': () => tr('已找到 blivechat。在那边打开直播间，并开启「通过服务器转发消息」'),
  'room-failed': () => tr('blivechat 没能进入直播间，请检查那边的身份码'),
}

function open(_room: string, sink: ChatSink) {
  const app = bridge(), id = 'room-' + Math.random().toString(36).slice(2, 12)
  if (!app) { sink.failed(tr('blivechat 只有桌面版能用')); return () => {} }
  let closed = false
  const off = app.onRoom((from, event) => {
    if (closed || from !== id) return
    if (event.type === 'on') sink.on(event.room)
    else if (event.type === 'waiting') sink.retrying(WAITING[event.why]())
    else heard(event, sink)
  })
  const refused = () => { if (!closed) sink.failed(tr('连不上 blivechat，请重新连接')) }
  app.open(id).then((ok) => { if (!ok) refused() }, refused)
  return () => { closed = true; off(); void app.close(id).catch(() => {}) }
}

export const blivechat: ChatSource = {
  name: 'blivechat', aside: 'bilibili',
  missing: () => bridge() ? null : 'blivechat 只有桌面版能用',
  giving: GIVING,
  address: (room) => `live.bilibili.com/${room}`,
  room: () => '',
  open,
}
