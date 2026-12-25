// What the 直播素材 show reaches the output window, one that went quiet for a while (covered and slowed down) included.
import assert from 'node:assert/strict'
import { test } from 'node:test'

const sent: { t: string; live?: { timers: object } }[] = []
let hear: (m: object) => void = () => {}
class Channel { set onmessage(f: (e: { data: object }) => void) { hear = (data) => f({ data }) } postMessage(m: { t: string }) { sent.push(m) } close() {} }
const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) } })
Object.assign(globalThis, { location: { search: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost' }, BroadcastChannel: Channel, window: globalThis, addEventListener: () => {}, document: { activeElement: null, documentElement: {} } })
const feed = await import('../src/widgetFeed')
const told = () => sent.splice(0).filter((m) => m.t === 'widgets')

test('an output window heard from again is told what changed while it was quiet, and only then', (t) => {
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  const off = feed.connectWidgets()
  hear({ t: 'hello', clear: false }); assert.equal(told().length, 1)
  feed.startTimer('a', 60); assert.equal(told().length, 1)
  hear({ t: 'alive', clear: false }); assert.equal(told().length, 0, 'nothing new')
  now += 6000; feed.startTimer('b', 60); assert.equal(told().length, 0, 'quiet: not sent')
  hear({ t: 'alive', clear: false })
  const [late, ...more] = told(); assert.deepEqual(Object.keys(late?.live?.timers ?? {}), ['a', 'b']); assert.equal(more.length, 0)
  hear({ t: 'alive', clear: false }); assert.equal(told().length, 0, 'told once')
  off()
})
