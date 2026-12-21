import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { BlivechatEvent } from '#protocol/blivechat'
import type { ChatSocket } from '../bilibili'
import { blivechatHost, installPlugin, LINK, PLUGIN, readLink, readMessage, removePlugin } from '../blivechat'

// ws has no types here; what these tests use of it
type Line = ChatSocket & { send(data: string): void }
const { WebSocket, WebSocketServer } = require('ws') as {
  WebSocket: new (url: string, options: object) => ChatSocket
  WebSocketServer: new (options: object) => { clients: Set<Line>; on(event: 'connection', listener: (socket: Line) => void): void }
}
const about = { name: 'Stage', version: '1.0.0', platform: process.platform }
const TOKEN = 'aB3'.repeat(10) + 'f0', CODE = 'IDENTITY-CODE'
function blivechatFolder(t: TestContext, marker = 'blivechat.exe') {
  // a space and a word the shells might trip over: people's folders have them
  const folder = join(mkdtempSync(join(tmpdir(), 'blive-')), 'live & 直播'); t.after(() => rmSync(join(folder, '..'), { recursive: true, force: true }))
  mkdirSync(join(folder, 'data', 'plugins'), { recursive: true }); writeFileSync(join(folder, marker), '')
  return folder
}
const own = (folder: string, name = '') => join(folder, 'data', 'plugins', PLUGIN, name)
const link = (folder: string, port: number, token = TOKEN) => writeFileSync(own(folder, LINK), `${port}\n${token}\n`)

test('the plugin: put in a blivechat folder alone, and its command, run as blivechat runs it, hands over the port and the token', (t) => {
  const folder = blivechatFolder(t)
  assert.equal(installPlugin(join(folder, 'data'), about), 'not-blivechat'); assert.ok(!existsSync(join(folder, 'data', 'data')))
  assert.equal(installPlugin(folder, about), null); assert.equal(installPlugin(blivechatFolder(t, 'blcsdk'), about), null, 'run from its source')
  const plugin = JSON.parse(readFileSync(own(folder, 'plugin.json'), 'utf8'))
  assert.deepEqual([plugin.name, plugin.version, plugin.enabled], ['Stage', '1.0.0', true])
  assert.equal(readLink(folder), null)
  const ran = spawnSync(plugin.run, { shell: true, cwd: own(folder), env: { ...process.env, BLC_PORT: '12450', BLC_TOKEN: TOKEN }, encoding: 'utf8' })
  assert.deepEqual([ran.status, ran.stdout, ran.stderr], [0, '', ''])
  assert.deepEqual(readLink(folder), { port: 12450, token: TOKEN })
  if (process.platform !== 'win32') assert.equal(statSync(own(folder, LINK)).mode & 0o077, 0, 'for this user alone')
  for (const bad of ['', '12450', `0\n${TOKEN}`, `99999\n${TOKEN}`, '12450\nshort', `x\n${TOKEN}`]) { writeFileSync(own(folder, LINK), bad); assert.equal(readLink(folder), null, JSON.stringify(bad)) }
  writeFileSync(own(folder, 'mine.txt'), ''); removePlugin(folder); assert.ok(existsSync(own(folder, 'mine.txt')) && !existsSync(own(folder, 'plugin.json')), 'what else is there stays')
  rmSync(own(folder, 'mine.txt')); removePlugin(folder); assert.ok(!existsSync(own(folder)))
})

const text = (user: string, words: string, id: string) => ['avatar', 1, user, 0, words, 0, 0, 1, 0, 1, 0, id, '', 0, [], [], 'uid', '', 0]
test('what it passes on: chat, paid gifts, paid messages and memberships; not free gifts, nor what plugins made up', () => {
  const cases: [unknown, BlivechatEvent[]][] = [
    [{ cmd: 50, data: text('小明', '你好', 'a') }, [{ type: 'said', user: '小明', text: '你好', id: 'a' }]],
    [{ cmd: 50, data: text('小明', '你好', 'a'), extra: { isFromPlugin: true } }, []],
    [{ cmd: 51, data: { id: 'g', authorName: '小红', totalCoin: 5200, num: 2 } }, [{ type: 'paid', user: '小红', batteries: 52, id: 'gift-g' }]],
    [{ cmd: 51, data: { id: 'g', authorName: '小红', totalCoin: 0, totalFreeCoin: 100 } }, []],
    [{ cmd: 52, data: { id: 'm', authorName: '小李', privilegeType: 3 } }, [{ type: 'guard', user: '小李', id: 'guard-m' }]],
    [{ cmd: 53, data: { id: 's', authorName: '小红', price: 30, content: '加油' } }, [{ type: 'said', user: '小红', text: '加油', id: 'sc-s' }, { type: 'paid', user: '小红', batteries: 300, id: 'sc-s' }]],
  ]
  for (const [message, events] of cases) assert.deepEqual(readMessage(message as Record<string, unknown>), events)
  for (const odd of [{}, { cmd: 50 }, { cmd: 50, data: {} }, { cmd: 51 }, { cmd: 51, data: [] }, { cmd: 52, data: 'x' }, { cmd: 53, data: null }, { cmd: 54, data: { ids: [1] } }, { cmd: 99 }]) assert.deepEqual(readMessage(odd), [])
})

/** a blivechat on a free port: its rooms, and the plugins' line */
async function standIn(t: TestContext) {
  const it = { port: 0, rooms: [] as unknown[], line: null as Line | null, beats: 0, refused: 0 }
  const server = createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${TOKEN}`) { it.refused++; response.writeHead(403).end(); return }
    response.end(JSON.stringify({ rooms: it.rooms }))
  })
  const lines = new WebSocketServer({ server, path: '/api/plugin/websocket', verifyClient: ({ req }: { req: { headers: Record<string, unknown> } }) => { const ok = req.headers.authorization === `Bearer ${TOKEN}`; if (!ok) it.refused++; return ok } })
  lines.on('connection', (socket) => { it.line = socket; socket.on('message', (data: unknown) => { if (JSON.parse(String(data)).cmd === 0) it.beats++ }); socket.send(JSON.stringify({ cmd: 1, data: {} })) })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)); it.port = (server.address() as AddressInfo).port
  t.after(() => { lines.clients.forEach((c) => c.terminate()); server.closeAllConnections(); server.close() })
  return { ...it, state: it, tell: (cmd: number, data: unknown, extra: unknown = {}) => it.line!.send(JSON.stringify({ cmd, data, extra })) }
}
const key = (value: string) => ({ type: 2, value })

test('the room it has open is read, one of them; its identity code and the token go no further', async (t) => {
  const folder = blivechatFolder(t), blive = await standIn(t)
  let kept = ''
  const told: unknown[][] = [], gone: (() => void)[] = []
  const page = { send: (...args: unknown[]) => { told.push(args) }, isDestroyed: () => false, on: (_: string, f: () => void) => gone.push(f) }
  const host = blivechatHost({ fetch, connect: (url, options) => new WebSocket(url, options), load: () => kept, save: (f) => { kept = f }, about })
  const until = async (event: BlivechatEvent) => { for (let i = 0; i < 400; i++) { if (told.some((m) => JSON.stringify(m[2]) === JSON.stringify(event))) return; await new Promise((r) => setTimeout(r, 10)) } assert.fail('never told ' + JSON.stringify(event) + ' in ' + JSON.stringify(told)) }

  assert.equal(host.choose(join(folder, 'data')).error, 'not-blivechat'); assert.equal(kept, '')
  assert.deepEqual(host.choose(folder), { folder, error: null })
  assert.equal(host.open(page, 'bad id!'), false)
  // not running yet; then it is, with a room page opened a moment later
  assert.equal(host.open(page, 'r1'), true); await until({ type: 'waiting', why: 'closed' })
  link(folder, blive.port); await until({ type: 'waiting', why: 'no-room' })
  blive.state.rooms = [{ roomId: null, roomKey: key(CODE) }]; blive.tell(2, {}, { roomId: null, roomKey: key(CODE) })
  blive.tell(50, text('早', '太早了', 'x0'), { roomKey: key(CODE) })
  blive.state.rooms = [{ roomId: 6, roomKey: key(CODE) }, { roomId: 7, roomKey: key('OTHER') }]; blive.tell(3, { isSuccess: true }, { roomId: 6, roomKey: key(CODE) })
  await until({ type: 'on', room: '6' })
  blive.tell(50, text('小李', '别的房间', 'x1'), { roomId: 7, roomKey: key('OTHER') })
  blive.tell(50, text('小明', '你好', 'x2'), { roomId: 6, roomKey: key(CODE) }); await until({ type: 'said', user: '小明', text: '你好', id: 'x2' })
  blive.tell(0, {}); for (let i = 0; i < 200 && !blive.state.beats; i++) await new Promise((r) => setTimeout(r, 10))
  assert.ok(blive.state.beats, 'says it is here')
  // the room closed there; then one it can't get into
  blive.state.rooms = []; told.length = 0; blive.tell(4, {}, { roomId: 6, roomKey: key(CODE) }); await until({ type: 'waiting', why: 'no-room' })
  blive.tell(3, { isSuccess: false }, { roomId: null, roomKey: key(CODE) }); await until({ type: 'waiting', why: 'room-failed' })
  const all = JSON.stringify(told); assert.ok(!all.includes(CODE) && !all.includes(TOKEN) && !all.includes('别的房间') && !all.includes('太早了'), all)

  // blivechat closed, then the plugin taken out: nothing left there
  told.length = 0; blive.state.line!.terminate(); await until({ type: 'waiting', why: 'closed' })
  assert.deepEqual(host.remove(), { folder: null, error: null }); assert.ok(!existsSync(own(folder)))
  gone[0]()  // the page left
  told.length = 0; await new Promise((r) => setTimeout(r, 50)); assert.deepEqual(told, [])
})

test('a token it no longer takes is asked about again, not given up on', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const folder = blivechatFolder(t), blive = await standIn(t), told: unknown[] = []
  installPlugin(folder, about); link(folder, blive.port, '0'.repeat(32)); blive.state.rooms = [{ roomId: 6, roomKey: key(CODE) }]
  const host = blivechatHost({ fetch, connect: (url, options) => new WebSocket(url, options), load: () => folder, save: () => {}, about })
  const spin = async (done: () => boolean) => { for (let i = 0; i < 5000 && !done(); i++) await new Promise((r) => setImmediate(r)); assert.ok(done(), JSON.stringify(told)) }
  host.open({ send: (_c, _i, event) => told.push(event), isDestroyed: () => false, on: () => {} }, 'r1')
  await spin(() => told.length === 1); assert.ok(blive.state.refused)
  link(folder, blive.port); t.mock.timers.tick(3000)  // turned on again there: a new token
  await spin(() => told.length === 2); assert.deepEqual(told, [{ type: 'waiting', why: 'closed' }, { type: 'on', room: '6' }])
  host.close('r1')
})
