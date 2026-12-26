import { tr } from '../i18n'
// A Bilibili live room's chat, read by the desktop app (desktop/src/bilibili.ts): a web page can't. Signed in there by
// the streamer (BilibiliAccount.tsx); signed out, Bilibili sends next to nothing.
import { readBilibiliRoom, type BilibiliRoomEvent, type BilibiliTrouble } from '../../../protocol/src/bilibili'
import type { ChatSink, ChatSource, GivingWords } from './source'

/** the app's side; undefined in a browser, and in a desktop build from before it */
export const bridge = () => typeof window === 'undefined' ? undefined : window.livlivDesktop?.bilibili

const TROUBLE: Record<BilibiliTrouble, () => string> = {
  network: () => tr('连不上 B站，正在重试'),
  limited: () => tr('B站暂时限制了访问，正在重试'),
  server: () => tr('B站弹幕服务器没有响应，正在重试'),
}

/** what a viewer said or gave, told in the words every source uses */
export function heard(event: Extract<BilibiliRoomEvent, { type: 'said' | 'paid' | 'guard' }>, sink: ChatSink) {
  if (event.type === 'said') sink.said(event.user, event.text, event.id)
  // a 电池 is worth about a Bit to the streamer, so one rule (每多少) fits both
  else if (event.type === 'paid') sink.given(event.user, { kind: 'cheer', bits: Math.min(event.batteries, 1_000_000) }, event.id)
  else sink.given(event.user, { kind: 'sub' }, event.id)
}

function open(room: string, sink: ChatSink) {
  const app = bridge(), id = 'room-' + Math.random().toString(36).slice(2, 12)
  if (!app) { sink.failed(tr('B站弹幕只有桌面版能读')); return () => {} }
  let closed = false
  const off = app.onRoom((from, event) => {
    if (closed || from !== id) return
    if (event.type === 'on') sink.on()
    else if (event.type === 'connecting') sink.retrying('')
    else if (event.type === 'retrying') sink.retrying(TROUBLE[event.why]())
    else if (event.type === 'no-room') sink.failed(tr('没有这个直播间，请检查直播间号'))
    else heard(event, sink)
  })
  const refused = () => { if (!closed) sink.failed(tr('连不上 B站，请重新连接')) }
  app.open(id, room).then((ok) => { if (!ok) refused() }, refused)
  return () => { closed = true; off(); void app.close(id).catch(() => {}) }
}

/** what its viewers give, whichever way the room is read */
export const GIVING: GivingWords = {
  about: '观众送礼物、发醒目留言、上舰或发口令时，小道具会飞向角色，角色会有反应',
  first: '先连接 B站直播间：连上以后才收得到礼物和上舰',
  cheer: { name: '礼物和醒目留言（电池）', each: '每多少电池', rule: '礼物和醒目留言每 {0} 电池投喂 {1} 个', tried: '模拟 {0} 电池的礼物：已投喂 {1} 个' },
  sub: { name: '上舰 / 续费', rule: '上舰投喂 {0} 个', tried: '模拟一次上舰：已投喂 {0} 个' },
  gift: null,
}

export const bilibili: ChatSource = {
  name: 'Bilibili', key: 'livliv-stage:bilibili',
  ask: 'B站直播间号或地址', wrong: '直播间号不对：请输入 live.bilibili.com/ 后面的数字',
  missing: () => bridge() ? null : 'B站弹幕只有桌面版能读',
  giving: GIVING,
  address: (room) => `live.bilibili.com/${room}`,
  room: readBilibiliRoom,
  open,
}
