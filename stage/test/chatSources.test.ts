import assert from 'node:assert/strict'
import { test } from 'node:test'
import { messages } from '../src/locales/messages'
import { LANGUAGES } from '../src/i18n'
import { PREFS } from '../src/core/prefs'
import { SOURCES, SOURCE_IDS, type SourceId } from '../src/chat/sources'
import type { ChatSink, ChatSource, GivenBody } from '../src/chat/source'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
const { connect, disconnect, chatState, blockUser, onChat, onAudienceMessage, onAudienceEvent } = await import('../src/danmaku')

test('each source keeps its room under a listed preference and has its words in every language', () => {
  assert.ok(SOURCE_IDS.length > 0)
  for (const id of SOURCE_IDS) {
    const source: ChatSource = SOURCES[id]
    assert.ok(source.key in PREFS, source.key)
    for (const text of [source.ask, source.wrong]) assert.ok(LANGUAGES.every((l) => messages[text]?.[l.id]), text)
  }
})

test('a source of another platform needs nothing of danmaku.ts: cleaning, repeats, blocked viewers and drops are the same for it', () => {
  const opened: { room: string; sink: ChatSink; closed: boolean }[] = []
  const id = 'elsewhere' as SourceId, sources = SOURCES as Record<string, ChatSource>
  sources[id] = {
    name: 'Elsewhere', key: 'elsewhere-room', ask: 'room', wrong: 'no such room', address: (room) => `elsewhere.example/${room}`,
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

    connect(id, '43')
    assert.deepEqual(opened.map((o) => o.closed), [true, false], 'the room read before is left first')
    disconnect()
    assert.deepEqual([opened[1].closed, chatState().status], [true, 'off'])
  } finally {
    offs.forEach((off) => off()); blockUser('Bob'); delete sources[id]; disconnect()
  }
})
