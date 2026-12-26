import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { onThisComputer, readObsAddress, type ObsState } from '#protocol/obs'
import { ANSWER, answer, obsHost, RETRY, type ObsSocket } from '../obs'
import type { OutputWindow } from '../obsSetup'

type Input = { kind: string; settings: Record<string, unknown>; muted: boolean; shown?: unknown }
type Fake = { port: number; asked: [string, Record<string, unknown>][]; identified: number; scenes: Map<string, { sourceName: string; sceneItemId: number; transform?: Record<string, unknown> }[]>; scene: string; inputs: Map<string, Input>; live: boolean; crashed: boolean
  event(type: string, data?: object): void; switchTo(name: string): void; stream(state: string): void; names(type: string): [string, Record<string, unknown>][]; close(): Promise<void> }
const { fakeObs } = require(join(__dirname, '../../test/fake-obs.cjs')) as { fakeObs(options?: object): Promise<Fake> }
const { WebSocket } = require('ws') as { WebSocket: new (url: string) => ObsSocket }

async function beside(t: TestContext, options: { platform?: string; [key: string]: unknown } = {}) {
  const obs = await fakeObs(options), told: ObsState[] = [], saved: string[] = []
  const at = { settings: { address: '', on: false }, secret: null as string | null, window: { id: 42, title: 'Stage: #1 · 输出', exe: 'Stage.exe' } as OutputWindow | null }
  const host = obsHost({
    connect: (url) => new WebSocket(url), settings: () => at.settings, keep: (s) => { at.settings = s }, load: () => at.secret,
    save: async (text) => { saved.push(text); at.secret = text || null; return true }, window: async () => at.window,
    platform: options.platform ?? 'darwin', name: 'Stage', tell: (s) => told.push(s),
  })
  t.after(async () => { host.close(); await obs.close() })
  const until = async (what: (s: ObsState) => boolean) => { for (let i = 0; i < 1000; i++) { if (what(host.state())) return host.state(); await new Promise((r) => setTimeout(r, 5)) } assert.fail('never: ' + what + ' in ' + JSON.stringify(host.state())) }
  return { obs, host, told, saved, at, until, on: async () => { await host.connect('127.0.0.1:' + obs.port, 'pass'); return until((s) => s.status === 'on' && s.scenes.length > 0) } }
}

test('an address: a host, its port or OBS\'s own; and whether it is this computer', () => {
  for (const [typed, address] of [['', '127.0.0.1:4455'], [' ws://192.168.1.5 ', '192.168.1.5:4455'], ['Desk.local:4460', 'desk.local:4460'], ['[::1]:4455', '[::1]:4455']]) assert.equal(readObsAddress(typed), address, typed)
  for (const bad of ['a b', 'host:0', 'host:99999', 'http://x/y', 'user@host', 'x:1:2', null, 4]) assert.equal(readObsAddress(bad), null, String(bad))
  assert.deepEqual(['127.0.0.1:4455', 'localhost:1', '[::1]:2', '192.168.1.5:4455', '127.0.0.1.evil.example:4455'].map(onThisComputer), [true, true, true, false, false])
})

test('the password answers the challenge, is kept for its address alone, and is never told', async (t) => {
  const { obs, host, told, saved, at, until, on } = await beside(t)
  // as the protocol describes it
  assert.equal(answer('supersecretpassword', 'lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=', '+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY='), '1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=')
  await host.connect('127.0.0.1:' + obs.port, null); await until((s) => s.status === 'password')
  await host.connect('127.0.0.1:' + obs.port, 'secret-wrong'); await until((s) => s.status === 'password'); assert.equal(obs.identified, 0)
  const now = await on(); assert.deepEqual([now.version, now.scenes, now.scene, now.password], ['33.0.3', ['Mine'], 'Mine', true])
  assert.deepEqual(JSON.parse(saved.at(-1)!), { address: '127.0.0.1:' + obs.port, password: 'pass' })
  assert.ok(!JSON.stringify(told).includes('secret-wrong') && !JSON.stringify([...told, at.settings]).includes('"pass"'))
  // another address: the one kept is not tried there
  const other = await fakeObs(); t.after(() => other.close())
  await host.connect('127.0.0.1:' + other.port, null); await until((s) => s.status === 'password'); assert.equal(host.state().password, false)
  await assert.rejects(host.connect('not an address!', 'x'))
  assert.equal((await host.forget()).status, 'off'); assert.deepEqual([at.secret, at.settings.on], [null, false])
})

test('one that takes the connection and never greets is given up and looked for again, not waited for without end', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let lines = 0, open = 0
  const silent = (): ObsSocket => { lines++; open++; return { on() {}, send() {}, terminate() { open-- } } }
  const host = obsHost({ connect: silent, settings: () => ({ address: '', on: true }), keep() {}, load: () => null, save: async () => true, window: async () => null, platform: 'darwin', name: 'Stage', tell() {} })
  host.resume(); assert.equal(host.state().status, 'connecting')
  t.mock.timers.tick(ANSWER); assert.deepEqual([host.state().status, lines, open], ['waiting', 1, 0])
  t.mock.timers.tick(RETRY); assert.deepEqual([lines, open], [2, 1]); host.close(); assert.equal(open, 0)
})

test('the scene, on macOS: made once with the window in it, found again however it is renamed, the streamer\'s own untouched', async (t) => {
  const { obs, host, at, on, until } = await beside(t, { notReady: 3 }); await on()
  // the streamer's: a scene of the same name with something in it, and a window capture
  obs.scenes.set('Stage', [{ sourceName: 'Cat', sceneItemId: 900 }]); obs.inputs.set('Cat', { kind: 'screen_capture', settings: { type: 1, window: 7 }, muted: false })
  const before = JSON.stringify([obs.scenes.get('Mine'), obs.scenes.get('Stage'), obs.inputs.get('Cat')])
  assert.deepEqual(await host.setUp(), { ok: true, scene: 'Stage 2', sound: 'with' })
  const [item] = obs.scenes.get('Stage 2')!, source = obs.inputs.get(item.sourceName)!
  assert.deepEqual([source.kind, source.settings.type, source.settings.window], ['screen_capture', 1, 42])
  assert.deepEqual([item.transform?.boundsType, item.transform?.boundsWidth, item.transform?.boundsHeight], ['OBS_BOUNDS_SCALE_INNER', 1280, 720])
  assert.equal(obs.scene, 'Mine', 'what is on air stays')
  // moved by the streamer, the source renamed, Stage's window opened anew, set up again: the same one, where it was put
  item.transform = { mine: true }; obs.inputs.delete(item.sourceName); item.sourceName = 'My avatar'; obs.inputs.set('My avatar', source)
  at.window = { ...at.window!, id: 43 }; await host.windowOpened(); assert.deepEqual([source.settings.window, source.shown], [43, 43])
  at.window = { ...at.window!, id: 44 }
  assert.deepEqual(await host.setUp(), { ok: true, scene: 'Stage 2', sound: 'with' })
  assert.deepEqual([source.settings.window, obs.scenes.size, obs.inputs.size, item.transform], [44, 3, 2, { mine: true }])
  // taken out of its scene by the streamer, but used in another: put back, not made again
  obs.scenes.set('Stage 2', []); obs.scenes.get('Mine')!.push({ sourceName: 'My avatar', sceneItemId: 901 })
  await host.setUp(); assert.equal(obs.inputs.size, 2)
  obs.scenes.get('Mine')!.pop(); assert.equal(JSON.stringify([obs.scenes.get('Mine'), obs.scenes.get('Stage'), obs.inputs.get('Cat')]), before)
  // found again by the next start
  host.resume(); await until((s) => s.status === 'on' && s.own !== null)
  at.window = null; assert.deepEqual(await host.setUp(), { ok: false, why: 'no-window' })
  assert.ok(!obs.crashed && !obs.asked.some(([type]) => /^Remove/.test(type)), 'nothing removed, no list that crashes OBS asked for')
})

test('on Windows: the window by its title and the program\'s sound, unless OBS takes the whole computer\'s already', async (t) => {
  const a = await beside(t, { platform: 'win32' }); await a.on()
  assert.deepEqual(await a.host.setUp(), { ok: true, scene: 'Stage', sound: 'made' }); await a.host.setUp()
  assert.deepEqual([...a.obs.inputs.values()].map((i) => [i.kind, i.settings.window, i.settings.priority]), [
    ['window_capture', 'Stage#3A #221 · 输出:Chrome_WidgetWin_1:Stage.exe', 1], ['wasapi_process_output_capture', 'Stage#3A #221 · 输出:Chrome_WidgetWin_1:Stage.exe', 1]])
  const b = await beside(t, { platform: 'win32', desktopAudio: true }); await b.on()
  assert.deepEqual(await b.host.setUp(), { ok: true, scene: 'Stage', sound: 'already' }); assert.equal(b.obs.inputs.size, 2)
  b.obs.inputs.get('Desktop Audio')!.muted = true; assert.deepEqual(await b.host.setUp(), { ok: true, scene: 'Stage', sound: 'made' })
  const old = await beside(t, { platform: 'win32', kinds: ['window_capture'] }); await old.on(); assert.deepEqual(await old.host.setUp(), { ok: true, scene: 'Stage', sound: 'manual' })
  const none = await beside(t, { kinds: ['window_capture'] }); await none.on(); assert.deepEqual(await none.host.setUp(), { ok: false, why: 'unsupported' }); assert.equal(none.obs.scenes.size, 1)
})

test('scenes are switched by name, followed as they change, and OBS closing is waited out', async (t) => {
  const { obs, host, on, until } = await beside(t); await on()
  obs.scenes.set('Break', []); obs.event('SceneListChanged'); await until((s) => s.scenes.includes('Break'))
  assert.deepEqual([await host.scene('Break'), await host.scene('Nowhere'), await host.scene(3)], [true, false, false]); await until((s) => s.scene === 'Break')
  const asked = obs.names('SetCurrentProgramScene').length; await host.scene('Break'); assert.equal(obs.names('SetCurrentProgramScene').length, asked, 'already on')
  obs.event('ExitStarted'); await until((s) => s.status === 'waiting'); assert.deepEqual([host.state().scenes, await host.scene('Break'), await host.setUp()], [[], false, { ok: false, why: 'failed' }])
  assert.equal(host.disconnect().status, 'off')
})

test('on air: only as asked, with its time and lost frames; one OBS can\'t start is said', async (t) => {
  const { obs, host, on, until } = await beside(t); await on()
  assert.equal(await host.stream(false), false, 'nothing to stop')
  assert.equal(await host.stream(true), true); await until((s) => s.stream.state === 'live'); assert.equal(await host.stream(true), false, 'on already')
  const live = await until((s) => s.stream.time > 0); assert.deepEqual([live.stream.time, live.stream.dropped], [3_723_000, 0.02])
  obs.stream('RECONNECTING'); await until((s) => s.stream.state === 'reconnecting'); obs.stream('RECONNECTED'); await until((s) => s.stream.state === 'live')
  await host.stream(false); await until((s) => s.stream.state === 'off'); assert.equal(host.state().stream.failed, false)
  obs.stream('STARTING'); await until((s) => s.stream.state === 'starting'); obs.stream('STOPPED'); await until((s) => s.stream.failed)
  assert.deepEqual([obs.names('StartStream').length, obs.names('StopStream').length], [1, 1])
})

test('a start OBS takes but doesn\'t make (no stream key) is said too', async (t) => {
  const { host, on, until } = await beside(t, { streamKey: false }); await on()
  assert.equal(await host.stream(true), true); await new Promise((r) => setTimeout(r, 2000)); await until((s) => s.stream.failed)
})
