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
const { givingOf, roomsOn, roomsRead } = await import('../src/chat/words')
const { chooseSource, connect, disconnect, inPlaceOf, chatState, blockUser, onChat, onAudienceMessage, onAudienceEvent } = await import('../src/danmaku')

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
    assert.deepEqual([chatState().status, chatState().rooms[id].error, opened.length], ['error', 'no such room', 0])

    connect(id, '42')
    const { room, sink } = opened[0]
    assert.deepEqual([room, chatState().status, chatState().source, chatState().rooms[id].channel, kept.get('elsewhere-room')], ['42', 'connecting', id, '42', '42'])
    sink.on(); assert.equal(chatState().status, 'on')

    sink.said('Ana', ' hello\n there ', 'm1'); sink.said('Ana', 'hello there', 'm1')  // the same message again
    sink.said('Ana', 'see https://example.org', 'm2'); sink.said('Ana', '!command', 'm3')
    blockUser('Bob'); sink.said('bob', 'hi', 'm4'); sink.given('BOB', { kind: 'sub' }, 'g0')
    sink.given('Ana', { kind: 'gift', count: 5 }, 'g1'); sink.given('Ana', { kind: 'gift', count: 5 }, 'g1')
    assert.deepEqual(ai, [`${id} Ana: hello there`])
    assert.deepEqual(all, ['hello there', '!command'])
    assert.deepEqual(given.map((g) => g.kind === 'gift' && g.count), [5])

    sink.retrying('back soon'); assert.deepEqual([chatState().status, chatState().rooms[id].error], ['connecting', 'back soon'])
    sink.on(); assert.deepEqual([chatState().status, chatState().rooms[id].error], ['on', ''])

    // no such room: left, said, and not tried again
    sink.failed('no such room here'); assert.deepEqual([chatState().status, chatState().rooms[id].error, opened[0].closed], ['error', 'no such room here', true])

    connect(id, '43')
    assert.deepEqual(opened.map((o) => o.closed), [true, false], 'the room read before is left first')
    disconnect()
    assert.deepEqual([opened[1].closed, chatState().status], [true, 'off'])
  } finally {
    offs.forEach((off) => off()); blockUser('Bob'); disconnect(); delete sources[id]
  }
})

test('the platform chosen is remembered with its room, as an older build kept them, and can be changed while another is read', () => {
  const sources = SOURCES as Record<string, ChatSource>, real = sources.bilibili
  sources.bilibili = { ...real, open: (_room, sink) => { sink.on(); return () => {} } }
  try {
    connect('bilibili', '6'); assert.deepEqual([chatState().source, chatState().rooms.bilibili.channel, kept.get('livliv-stage:chat-source'), kept.get('livliv-stage:bilibili')], ['bilibili', '6', 'bilibili', '6'])
    chooseSource('twitch'); assert.deepEqual([chatState().source, chatState().rooms.bilibili.status, kept.get('livliv-stage:chat-source')], ['twitch', 'on', 'twitch'])
  } finally { sources.bilibili = real; disconnect() }
})

test('several platforms at once: each comes, goes and fails by itself, and one never eats another\'s messages', () => {
  const sources = SOURCES as Record<string, ChatSource>, real = { ...sources }, sinks: Record<string, ChatSink> = {}, closed: string[] = []
  for (const id of SOURCE_IDS) sources[id] = { ...real[id], room: (typed) => typed, open: (_room, sink) => { sinks[id] = sink; return () => closed.push(id) } }
  const ai: string[] = [], said: string[] = [], given: string[] = [], ids = new Set<string>()
  const offs = [onChat((c) => ai.push(`${c.from} ${c.text}`)), onAudienceMessage((c) => { said.push(`${c.from} ${c.text}`); ids.add(c.id) }), onAudienceEvent((e) => { given.push(e.from); ids.add(e.id) })]
  try {
    connect('twitch', 'ronni'); connect('bilibili', '6')
    sinks.twitch.on(); assert.deepEqual([chatState().status, chatState().rooms.bilibili.status], ['on', 'connecting'])
    sinks.bilibili.on(); assert.deepEqual(roomsOn(chatState().rooms), ['twitch', 'bilibili']); assert.equal(roomsRead(chatState().rooms), 'Twitch + Bilibili')
    assert.deepEqual(givingOf(chatState().rooms, 'twitch'), [real.twitch.giving, real.bilibili.giving])
    // the same number, name and words on both: two viewers
    for (const id of ['twitch', 'bilibili']) { sinks[id].said('Ana', 'hello', '1'); sinks[id].said('Ana', 'hello', '1'); sinks[id].given('Ana', { kind: 'sub' }, '1'); sinks[id].given('Ana', { kind: 'sub' }, '1') }
    assert.deepEqual([said, ai, given, ids.size], [['twitch hello', 'bilibili hello'], ['twitch hello', 'bilibili hello'], ['twitch', 'bilibili'], 2])
    blockUser('Ana'); sinks.twitch.said('ana', 'again', '2'); sinks.bilibili.given('ANA', { kind: 'sub' }, '2'); blockUser('Ana'); assert.deepEqual([said.length, given.length], [2, 2], 'blocked everywhere')

    // one lost: said of it alone; one left: the other's are still remembered
    sinks.twitch.retrying('soon'); assert.deepEqual([chatState().status, chatState().rooms.twitch.error, chatState().rooms.bilibili.error], ['on', 'soon', ''])
    sinks.twitch.failed('gone'); assert.deepEqual([chatState().status, chatState().rooms.twitch.status, closed], ['on', 'error', ['twitch']])
    disconnect('twitch'); assert.deepEqual([chatState().rooms.twitch.status, chatState().rooms.bilibili.status], ['off', 'on']); assert.equal(roomsRead(chatState().rooms), 'Bilibili 6')
    sinks.bilibili.said('Ana', 'hello', '1'); assert.equal(said.length, 2)

    // another way into the same platform takes its place: the room would count twice
    assert.equal(inPlaceOf('blivechat', chatState().rooms), 'bilibili')
    connect('blivechat', ''); assert.deepEqual([chatState().rooms.bilibili.status, chatState().rooms.blivechat.status, closed], ['off', 'connecting', ['twitch', 'bilibili']])
    connect('twitch', 'ronni'); assert.equal(chatState().rooms.blivechat.status, 'connecting')
    sinks.blivechat.on('6'); sinks.twitch.on(); assert.equal(givingOf(chatState().rooms, 'twitch').length, 2)
    disconnect(); assert.deepEqual([chatState().status, roomsOn(chatState().rooms)], ['off', []])
    assert.deepEqual(givingOf(chatState().rooms, 'twitch'), [real.twitch.giving], 'none read: the one being set up')
  } finally { offs.forEach((off) => off()); disconnect(); Object.assign(sources, real); chooseSource('twitch') }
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
    tell(id, { type: 'retrying', why: 'limited' }); assert.deepEqual([chatState().status, chatState().rooms.bilibili.error], ['connecting', 'B站暂时限制了访问，正在重试'])
    tell(id, { type: 'no-room' }); assert.equal(chatState().status, 'error'); assert.deepEqual(closed, [id])
    tell(id, { type: 'on' }); assert.equal(chatState().status, 'error', 'nothing after it is closed')
    answer = false; connect('bilibili', '6'); await new Promise((resolve) => setImmediate(resolve)); assert.equal(chatState().status, 'error')
  } finally { offs.forEach((off) => off()); disconnect(); Reflect.deleteProperty(globalThis, 'window') }
})

test('blivechat: no room to type; the one it has open is shown, and what is missing on its side is said', () => {
  connect('blivechat', ''); assert.deepEqual([chatState().status, chatState().rooms.blivechat.error], ['error', 'blivechat 只有桌面版能用'], 'in a browser')
  type Tell = (id: string, event: BlivechatEvent) => void
  const opened: string[] = [], closed: string[] = []
  let tell: Tell = () => {}
  const blivechat = { open: async (id: string) => { opened.push(id); return true }, close: async (id: string) => { closed.push(id) }, onRoom: (f: Tell) => { tell = f; return () => {} } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { livlivDesktop: { blivechat } } })
  const said: string[] = [], given: GivenBody[] = [], offs = [onAudienceMessage((c) => said.push(c.text)), onAudienceEvent((e) => given.push(e))]
  try {
    connect('blivechat', ''); const [id] = opened
    tell(id, { type: 'waiting', why: 'closed' }); assert.deepEqual([chatState().status, chatState().rooms.blivechat.error], ['connecting', '等待 blivechat 启动…'])
    tell('another', { type: 'on', room: '1' }); assert.equal(chatState().status, 'connecting')
    tell(id, { type: 'on', room: '6' }); assert.deepEqual([chatState().status, chatState().rooms.blivechat.channel, chatState().rooms.blivechat.error], ['on', '6', ''])
    tell(id, { type: 'said', user: 'Ana', text: '你好', id: 'c1' }); tell(id, { type: 'paid', user: 'Ana', batteries: 300, id: 'c2' }); tell(id, { type: 'guard', user: 'Ana' })
    assert.deepEqual(said, ['你好']); assert.deepEqual(given.map((g) => g.kind === 'cheer' ? g.bits : g.kind), [300, 'sub'])
    disconnect(); assert.deepEqual(closed, [id])
  } finally { offs.forEach((off) => off()); disconnect(); delete (globalThis as { window?: unknown }).window; chooseSource('twitch') }
})
