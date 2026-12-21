import assert from 'node:assert/strict'
import { test } from 'node:test'
import { messages } from '../src/locales/messages'
import { LANGUAGES } from '../src/i18n'
import { PREFS } from '../src/core/prefs'
import { SOURCES, SOURCE_IDS, type SourceId } from '../src/chat/sources'
import type { ChatSink, ChatSource, GivenBody } from '../src/chat/source'
import type { BilibiliRoomEvent } from '../../protocol/src/bilibili'
import type { BlivechatEvent } from '../../protocol/src/blivechat'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
const { chooseSource, connect, disconnect, chatState, blockUser, onChat, onAudienceMessage, onAudienceEvent } = await import('../src/danmaku')

test('each source keeps its room under a listed preference and has its words in every language', () => {
  assert.ok(SOURCE_IDS.length > 0)
  for (const id of SOURCE_IDS) {
    const source: ChatSource = SOURCES[id]
    assert.equal(!source.key, !source.ask, 'a room typed here is remembered'); if (source.key) assert.ok(source.key in PREFS, source.key)
    const { giving: { about, first, cheer, sub, gift } } = source
    for (const text of [...(source.ask ? [source.ask, source.wrong ?? ''] : []), about, first, ...Object.values(cheer), ...Object.values(sub), ...Object.values(gift ?? {})]) assert.ok(LANGUAGES.every((l) => messages[text]?.[l.id]), text)
  }
})

test('a source of another platform needs nothing of danmaku.ts: cleaning, repeats, blocked viewers and drops are the same for it', () => {
  const opened: { room: string; sink: ChatSink; closed: boolean }[] = []
  const id = 'elsewhere' as SourceId, sources = SOURCES as Record<string, ChatSource>
  sources[id] = {
    name: 'Elsewhere', key: 'elsewhere-room', ask: 'room', wrong: 'no such room', giving: SOURCES.twitch.giving, address: (room) => `elsewhere.example/${room}`,
    room: (typed) => /^\d+$/.test(typed) ? typed : null,
    open(room, sink) { const it = { room, sink, closed: false }; opened.push(it); return () => { it.closed = true } },
  }
  const ai: string[] = [], all: string[] = [], given: GivenBody[] = []
  const offs = [onChat((c) => ai.push(`${c.from} ${c.user}: ${c.text}`)), onAudienceMessage((c) => all.push(c.text)), onAudienceEvent((e) => given.push(e))]
  try {
    connect(id, 'not a room')
    assert.deepEqual([chatState().status, chatState().error, opened.length], ['error', 'no such room', 0])

    connect(id, '42')
    const { room, sink } = opened[0]
    assert.deepEqual([room, chatState().status, chatState().source, chatState().channel, kept.get('elsewhere-room')], ['42', 'connecting', id, '42', '42'])
    sink.on(); assert.equal(chatState().status, 'on')

    sink.said('Ana', ' hello\n there ', 'm1'); sink.said('Ana', 'hello there', 'm1')  // the same message again
    sink.said('Ana', 'see https://example.org', 'm2'); sink.said('Ana', '!command', 'm3')
    blockUser('Bob'); sink.said('bob', 'hi', 'm4'); sink.given('BOB', { kind: 'sub' }, 'g0')
    sink.given('Ana', { kind: 'gift', count: 5 }, 'g1'); sink.given('Ana', { kind: 'gift', count: 5 }, 'g1')
    assert.deepEqual(ai, [`${id} Ana: hello there`])
    assert.deepEqual(all, ['hello there', '!command'])
    assert.deepEqual(given.map((g) => g.kind === 'gift' && g.count), [5])

    sink.retrying('back soon'); assert.deepEqual([chatState().status, chatState().error], ['connecting', 'back soon'])
    sink.on(); assert.deepEqual([chatState().status, chatState().error], ['on', ''])

    // no such room: left, said, and not tried again
    sink.failed('no such room here'); assert.deepEqual([chatState().status, chatState().error, opened[0].closed], ['error', 'no such room here', true])

    connect(id, '43')
    assert.deepEqual(opened.map((o) => o.closed), [true, false], 'the room read before is left first')
    disconnect()
    assert.deepEqual([opened[1].closed, chatState().status], [true, 'off'])
  } finally {
    offs.forEach((off) => off()); blockUser('Bob'); delete sources[id]; disconnect()
  }
})

test('the platform chosen is remembered with its room, and can\'t be changed while a room is read', () => {
  kept.set('livliv-stage:bilibili', '6')
  chooseSource('bilibili'); assert.deepEqual([chatState().source, chatState().channel, kept.get('livliv-stage:chat-source')], ['bilibili', '6', 'bilibili'])
  const sources = SOURCES as Record<string, ChatSource>, real = sources.bilibili
  sources.bilibili = { ...real, open: () => () => {} }
  try { connect('bilibili', '6'); chooseSource('twitch'); assert.equal(chatState().source, 'bilibili') } finally { sources.bilibili = real; disconnect() }
  chooseSource('twitch'); assert.equal(chatState().source, 'twitch')
})

test('Bilibili is read through the desktop app: its events in the editor\'s words, and its own room only', async () => {
  connect('bilibili', '6'); assert.deepEqual([chatState().status, SOURCES.bilibili.missing!()], ['error', 'B站弹幕只有桌面版能读'], 'in a browser')
  type Tell = (id: string, event: BilibiliRoomEvent) => void
  const opened: [string, string][] = [], closed: string[] = []
  let tell: Tell = () => {}, answer = true
  const bilibili = { open: async (id: string, room: string) => { opened.push([id, room]); return answer }, close: async (id: string) => { closed.push(id) }, onRoom: (f: Tell) => { tell = f; return () => {} } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { livlivDesktop: { bilibili } } })
  const said: string[] = [], given: GivenBody[] = [], offs = [onAudienceMessage((c) => said.push(c.text)), onAudienceEvent((e) => given.push(e))]
  try {
    assert.equal(SOURCES.bilibili.missing!(), null)
    connect('bilibili', 'https://live.bilibili.com/6'); const [id, room] = opened[0]; assert.equal(room, '6')
    tell('another', { type: 'on' }); assert.equal(chatState().status, 'connecting')
    tell(id, { type: 'on' }); assert.equal(chatState().status, 'on')
    tell(id, { type: 'said', user: 'Ana', text: '你好', id: 'b1' }); tell(id, { type: 'said', user: 'Ana', text: '你好', id: 'b1' })
    tell(id, { type: 'paid', user: 'Ana', batteries: 300, id: 'b2' }); tell(id, { type: 'guard', user: 'Ana' })
    assert.deepEqual(said, ['你好']); assert.deepEqual(given.map((g) => g.kind === 'cheer' ? g.bits : g.kind), [300, 'sub'])
    tell(id, { type: 'retrying', why: 'limited' }); assert.deepEqual([chatState().status, chatState().error], ['connecting', 'B站暂时限制了访问，正在重试'])
    tell(id, { type: 'no-room' }); assert.equal(chatState().status, 'error'); assert.deepEqual(closed, [id])
    tell(id, { type: 'on' }); assert.equal(chatState().status, 'error', 'nothing after it is closed')
    answer = false; connect('bilibili', '6'); await new Promise((resolve) => setImmediate(resolve)); assert.equal(chatState().status, 'error')
  } finally { offs.forEach((off) => off()); disconnect(); Reflect.deleteProperty(globalThis, 'window') }
})

test('blivechat: no room to type; the one it has open is shown, and what is missing on its side is said', () => {
  connect('blivechat', ''); assert.deepEqual([chatState().status, chatState().error], ['error', 'blivechat 只有桌面版能用'], 'in a browser')
  type Tell = (id: string, event: BlivechatEvent) => void
  const opened: string[] = [], closed: string[] = []
  let tell: Tell = () => {}
  const blivechat = { open: async (id: string) => { opened.push(id); return true }, close: async (id: string) => { closed.push(id) }, onRoom: (f: Tell) => { tell = f; return () => {} } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { livlivDesktop: { blivechat } } })
  const said: string[] = [], given: GivenBody[] = [], offs = [onAudienceMessage((c) => said.push(c.text)), onAudienceEvent((e) => given.push(e))]
  try {
    connect('blivechat', ''); const [id] = opened
    tell(id, { type: 'waiting', why: 'closed' }); assert.deepEqual([chatState().status, chatState().error], ['connecting', '等待 blivechat 启动…'])
    tell('another', { type: 'on', room: '1' }); assert.equal(chatState().status, 'connecting')
    tell(id, { type: 'on', room: '6' }); assert.deepEqual([chatState().status, chatState().channel, chatState().error], ['on', '6', ''])
    tell(id, { type: 'said', user: 'Ana', text: '你好', id: 'c1' }); tell(id, { type: 'paid', user: 'Ana', batteries: 300, id: 'c2' }); tell(id, { type: 'guard', user: 'Ana' })
    assert.deepEqual(said, ['你好']); assert.deepEqual(given.map((g) => g.kind === 'cheer' ? g.bits : g.kind), [300, 'sub'])
    disconnect(); assert.deepEqual(closed, [id])
  } finally { offs.forEach((off) => off()); disconnect(); delete (globalThis as { window?: unknown }).window; chooseSource('twitch') }
})
