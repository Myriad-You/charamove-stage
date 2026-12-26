import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ObsState } from '../../protocol/src/obs'

const kept = new Map<string, string>([['livliv-stage:obs-scenes', '{"gone":"Old"}']])
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '', pathname: '/' } })
globalThis.addEventListener ??= () => {}
Object.defineProperty(globalThis, 'document', { configurable: true, value: { activeElement: null } })
Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class {} })
Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined })  // one left open keeps Node running
const { obsFor, obsState, pair, readPairs, stageFor, watchObs } = await import('../src/obs')
const { store } = await import('../src/scene')

test('pairs as they were kept; anything else is none', () => {
  assert.deepEqual(readPairs('{"a":"Game","b":3,"c":""}'), { a: 'Game' })
  for (const bad of [null, '', '[]', '"x"', '{broken']) assert.deepEqual(readPairs(bad), {}, String(bad))
})

test('which scene the other side takes: none when it goes with the one shown already', () => {
  const pairs = { a: 'Game', b: 'Game', c: 'Break' }, on = { status: 'on', scene: 'Game', scenes: ['Game', 'Break'] } as const
  assert.deepEqual([stageFor(pairs, 'Game', 'b', ['a', 'b', 'c']), stageFor(pairs, 'Game', 'c', ['a', 'b', 'c']), stageFor(pairs, 'Other', 'a', ['a'])], [null, 'a', null])
  assert.deepEqual([obsFor(pairs, 'c', { ...on, scenes: [...on.scenes] }), obsFor(pairs, 'a', { ...on, scenes: [...on.scenes] }), obsFor(pairs, 'c', { ...on, scenes: ['Game'] }), obsFor(pairs, 'c', { ...on, scenes: ['Break'], status: 'waiting' })], ['Break', null, null, null])
})

test('a switch on either side brings the other, once; connecting moves neither', async () => {
  const asked: string[] = [], state = (scene: string, status: ObsState['status'] = 'on'): ObsState => ({ address: '', password: true, status, version: '33', scenes: ['Game', 'Break'], scene, own: null, stream: { state: 'off', time: 0, dropped: 0, failed: false } })
  let tell = (_: ObsState) => {}
  const obs = { get: async () => state('', 'waiting'), onState: (f: typeof tell) => { tell = f; return () => {} }, scene: async (name: string) => { asked.push(name); tell(state(name)); return true } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: Object.assign(globalThis, { livlivDesktop: { obs } }) })
  const first = store.get().id, off = watchObs(); await new Promise((r) => setImmediate(r))
  assert.deepEqual(obsState().pairs, { gone: 'Old' })
  const second = store.addScene(true)!; store.switchScene(first); pair(first, 'Game'); pair(second, 'Break')
  // the app tells that it is connected first, and OBS's scene once it has read it (desktop/src/obs.ts greet)
  tell(state('')); tell(state('Break')); assert.equal(store.get().id, first, 'as it connects, each stays')
  tell(state('', 'waiting')); tell(state('')); tell(state('Break')); assert.equal(store.get().id, first, 'and as OBS comes back')
  tell(state('Game')); store.switchScene(second); assert.deepEqual([asked, store.get().id], [['Break'], second])
  tell(state('Game')); assert.equal(store.get().id, first); assert.deepEqual(asked, ['Break'], 'not sent back')
  pair(second, ''); store.switchScene(second); assert.deepEqual([asked, JSON.parse(kept.get('livliv-stage:obs-scenes')!)], [['Break'], { gone: 'Old', [first]: 'Game' }])
  off(); Reflect.deleteProperty(globalThis, 'window')
})

test('a switch in OBS while a curtain closes here is the last word; OBS telling what it was asked for is not', async () => {
  const { goTo, outputBy, keepTime } = await import('../src/cut')
  let does = true
  const asked: string[] = [], state = (scene: string): ObsState => ({ address: '', password: true, status: 'on', version: '33', scenes: ['Game', 'Break', 'Ad'], scene, own: null, stream: { state: 'off', time: 0, dropped: 0, failed: false } })
  let tell = (_: ObsState) => {}
  const obs = { get: async () => state('Game'), onState: (f: typeof tell) => { tell = f; return () => {} }, scene: async (name: string) => { asked.push(name); return does } }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: Object.assign(globalThis, { livlivDesktop: { obs } }) })
  const first = store.get().id, second = store.addScene(true)!, third = store.addScene(true)!
  const wipe = { wall: '#ffffff', paper: '#ffffff', line: '#333333', fill1: '#ffcccc', fill2: '#ccccff', stickers: [] }
  for (const id of [first, second, third]) { store.switchScene(id); store.set({ wipe }) }
  store.switchScene(first); outputBy(() => true)
  const off = watchObs(); await new Promise((r) => setImmediate(r)); for (const id of Object.keys(obsState().pairs)) pair(id, '')
  pair(first, 'Game'); pair(second, 'Break'); pair(third, '')
  const covered = () => keepTime(Date.now() + 1000)
  tell(state('Game'))
  goTo(second); tell(state('Ad')); covered(); assert.deepEqual([store.get().id, asked], [first, []], 'gone to the ad in OBS: it stays there')
  goTo(second); tell(state('Game')); covered(); assert.deepEqual([store.get().id, asked], [first, []], 'back to the one shown here: no longer to the other')
  goTo(second); covered(); assert.deepEqual([store.get().id, asked], [second, ['Break']])
  goTo(third); tell(state('Break')); covered(); assert.equal(store.get().id, third, 'OBS has only done as asked')
  // turned down by OBS, then picked there by hand: that is a choice like any other
  tell(state('Game')); assert.equal(store.get().id, first)
  does = false; goTo(second); covered(); await new Promise((r) => setImmediate(r)); store.switchScene(first)
  goTo(third); tell(state('Break')); covered(); assert.equal(store.get().id, second)
  // told late, after going back here already: both on the same one in the end
  does = true; tell(state('Game')); goTo(second); covered(); store.switchScene(first); tell(state('Break')); assert.equal(store.get().id, second)
  off(); outputBy(() => false); store.switchScene(first); Reflect.deleteProperty(globalThis, 'window')
})
