import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test, type TestContext } from 'node:test'
import { deflateSync } from 'node:zlib'
import { readBilibiliRoom, type BilibiliRoomEvent, type BilibiliState } from '#protocol/bilibili'
import { MISSES, accountFrom, AUTH_WAIT, BEAT, bilibiliHost, POLL, retryWait, type ChatSocket } from '../bilibili'
import { AUTH, AUTH_REPLY, decode, encode, HEARTBEAT, MESSAGE, read, signed, signingKey } from '../bilibiliWire'

const IMG = 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png', SUB = 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'
const said = (value: unknown) => read(Buffer.from(JSON.stringify(value)))
const batch = (...packets: Buffer[]) => { const packet = encode(MESSAGE), body = deflateSync(Buffer.concat(packets)), head = packet.subarray(0, 16); head.writeUInt32BE(16 + body.length, 0); head.writeUInt16BE(2, 6); return Buffer.concat([head, body]) }
const danmu = (user: string, text: string, id = '') => ({ cmd: 'DANMU_MSG', info: [[...Array(15).fill(0), { extra: JSON.stringify({ id_str: id }) }], text, [1, user]] })

test('a room is its number or its address, and nothing else', () => {
  for (const [typed, room] of [['6', '6'], [' 21452505 ', '21452505'], ['https://live.bilibili.com/6?spm=1', '6'], ['live.bilibili.com/6/', '6'], ['https://live.bilibili.com/h5/6', '6'], ['007', '7']]) assert.equal(readBilibiliRoom(typed), room, typed)
  for (const bad of ['', '0', 'abc', '-6', '6 7', '1234567890123', 'https://live.bilibili.com/', 'https://live.bilibili.com.evil.example/6', 'https://evil.example/live.bilibili.com/6', 'https://www.bilibili.com/6', 6, null]) assert.equal(readBilibiliRoom(bad), null, String(bad))
})

test('packets: several in one message, a batch opened, and nothing thrown on what is broken', () => {
  const a = encode(MESSAGE, 'a'), b = encode(AUTH_REPLY, 'b')
  assert.deepEqual(decode(Buffer.concat([a, b])).map((p) => [p.operation, String(p.body)]), [[MESSAGE, 'a'], [AUTH_REPLY, 'b']])
  assert.deepEqual(decode(Buffer.concat([batch(a, b), a])).map((p) => String(p.body)), ['a', 'b', 'a'])
  assert.deepEqual(decode(batch(batch(a), b)).map((p) => String(p.body)), ['b'], 'a batch in a batch is not opened')
  assert.deepEqual(decode(Buffer.concat([a, b.subarray(0, 16)])).map((p) => String(p.body)), ['a'], 'cut short')
  const broken = batch(a); broken.fill(0xff, 18)
  assert.deepEqual(decode(Buffer.concat([broken, a])).map((p) => String(p.body)), ['a'])
  assert.equal(decode(batch(Buffer.alloc(8 * 1024 * 1024))).length, 0, 'a batch that blows up is dropped')
  const short = encode(MESSAGE); short.writeUInt32BE(0, 0); assert.deepEqual(decode(short), [])
})

/** a protobuf field: a number or bytes */
const varint = (n: number): number[] => n < 128 ? [n] : [n % 128 + 128, ...varint(Math.floor(n / 128))]
const field = (n: number, value: number | string | Buffer) => typeof value === 'number' ? Buffer.from([...varint(n * 8), ...varint(value)]) : Buffer.concat([Buffer.from([...varint(n * 8 + 2), ...varint(Buffer.byteLength(value))]), Buffer.from(value)])

test('what viewers say and give: chat, paid messages, paid gifts old and new, memberships; free gifts and the rest are nothing', () => {
  assert.deepEqual(said(danmu('小明', '你好', 'x1')), [{ type: 'said', user: '小明', text: '你好', id: 'x1' }])
  assert.deepEqual(said({ cmd: 'DANMU_MSG:4:0:2:2:2:0', info: [[], '你好', [1, '小明']] }), [{ type: 'said', user: '小明', text: '你好' }])
  assert.deepEqual(said({ cmd: 'SUPER_CHAT_MESSAGE', data: { id: 9, price: 30, message: '加油', user_info: { uname: '小红' } } }), [{ type: 'said', user: '小红', text: '加油', id: 'sc-9' }, { type: 'paid', user: '小红', batteries: 300, id: 'sc-9' }])
  assert.deepEqual(said({ cmd: 'SEND_GIFT', data: { giftName: '花', uname: '小红', num: 2, coin_type: 'gold', total_coin: 5200, tid: '77' } }), [{ type: 'paid', user: '小红', batteries: 52, id: 'gift-77' }])
  assert.deepEqual(said({ cmd: 'SEND_GIFT', data: { giftName: '辣条', uname: '小红', num: 2, coin_type: 'silver', total_coin: 5200 } }), [])
  assert.deepEqual(said({ cmd: 'SEND_GIFT', data: { giftName: '花', uname: '小红', coin_type: 'gold', total_coin: 1e400 } }), [])
  const pb = (coin: string) => Buffer.concat([field(2, '小红'), field(10, Buffer.concat([field(2, '花'), field(3, 2), field(5, 100), field(6, 200), field(8, coin)]))]).toString('base64')
  assert.deepEqual(said({ cmd: 'SEND_GIFT_V2', data: { pb: pb('gold') } }), [{ type: 'paid', user: '小红', batteries: 2 }])
  assert.deepEqual(said({ cmd: 'SEND_GIFT_V2', data: { pb: pb('silver') } }), [])
  assert.deepEqual(said({ cmd: 'SEND_GIFT_V2', data: { pb: field(15, field(2, field(1, '小李'))).toString('base64') } }), [], 'no gift in it')
  assert.deepEqual(said({ cmd: 'GUARD_BUY', data: { username: '小红', gift_name: '舰长' } }), [{ type: 'guard', user: '小红' }])
  for (const odd of [{}, [], { cmd: 'ONLINE_RANK_V2' }, { cmd: 'DANMU_MSG' }, { cmd: 'DANMU_MSG', info: 'x' }, { cmd: 'SEND_GIFT' }, { cmd: 'SEND_GIFT_V2', data: { pb: '////' } }, { cmd: 'SUPER_CHAT_MESSAGE', data: null }]) assert.deepEqual(said(odd), [], JSON.stringify(odd))
  assert.deepEqual(read(Buffer.from('{ broken')), [])
})

test('the web page\'s signature, as its published example has it', () => {
  const key = signingKey(IMG, SUB)
  assert.equal(key, 'ea1db124af3c7062474693fa704f4ff8')
  assert.equal(signed({ foo: '114', bar: '514', zab: 1919810 }, key!, 1702204169), 'bar=514&foo=114&wts=1702204169&zab=1919810&w_rid=8f6f2b5b3d485fe1886cec6a0be8c5d4')
  assert.equal(signingKey('x', undefined), null)
})

test('the account in a confirmed sign-in: from the cookies or the address, its value untouched, the posting token left out', () => {
  const address = 'https://passport.biligame.com/crossDomain?DedeUserID=42&Expires=1800000000&SESSDATA=abc%2C180%2Cdef*11&bili_jct=0123&gourl=x'
  const whole = { uid: 42, sessdata: 'abc%2C180%2Cdef*11', expires: 1_800_000_000_000, name: '' }
  assert.deepEqual(accountFrom([], address), whole)
  assert.deepEqual(accountFrom(['SESSDATA=abc%2C180%2Cdef*11; Path=/; HttpOnly', 'DedeUserID=42; Path=/', 'bili_jct=0123'], null), { ...whole, expires: 0 })
  for (const bad of ['', 'https://x/?DedeUserID=42', 'https://x/?SESSDATA=abcdefgh1', 'https://x/?DedeUserID=no&SESSDATA=abcdefgh1']) assert.equal(accountFrom([], bad), null, bad)
})

// ------------------------------------------------ the host, against a pretend Bilibili

class FakeSocket extends EventEmitter {
  sent: { operation: number; body: string }[] = []; gone = false
  send(data: Buffer) { for (const p of decode(data)) this.sent.push({ operation: p.operation, body: String(p.body) }) }
  terminate() { this.gone = true }
  open() { this.emit('open'); this.emit('message', encode(AUTH_REPLY, '{"code":0}')) }
}
const SESSION = 'secret%2Csession*1'
function world(t: TestContext, saved: string | null = null) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_700_000_000_000 })
  const asked: { url: string; cookie: string }[] = [], sockets: { url: string; socket: FakeSocket }[] = [], rooms: [string, BilibiliRoomEvent][] = [], states: BilibiliState[] = []
  const answers: Record<string, (url: URL, cookie: string) => unknown> = {
    '/room/v1/Room/room_init': (url) => url.searchParams.get('id') === '404' ? { code: 60004, data: [] } : { code: 0, data: { room_id: 5440 } },
    '/room/v1/Danmu/getConf': () => ({ code: 0, data: { token: 'guest', host_server_list: [{ host: 'one.chat.bilibili.com' }, { host: 'two.chat.bilibili.com' }] } }),
    '/xlive/web-room/v1/index/getDanmuInfo': () => ({ code: 0, data: { token: 'member', host_list: [{ host: 'one.chat.bilibili.com' }] } }),
    '/x/frontend/finger/spi': () => ({ code: 0, data: { b_3: 'VISITOR-1infoc' } }),
    '/x/web-interface/nav': (_, cookie) => cookie.includes(SESSION) ? { code: 0, data: { isLogin: true, uname: '主播', wbi_img: { img_url: IMG, sub_url: SUB } } } : { code: -101, data: { isLogin: false, wbi_img: { img_url: IMG, sub_url: SUB } } },
    '/x/passport-login/web/qrcode/generate': () => ({ code: 0, data: { url: 'https://account.bilibili.com/h5/scan?qrcode_key=k1', qrcode_key: 'k1' } }),
    '/x/passport-login/web/qrcode/poll': () => ({ code: 0, data: { code: 86101 } }),
  }
  const disk = { text: saved, works: true }
  const host = bilibiliHost({
    async fetch(url, init) {
      const u = new URL(url), cookie = init.headers.Cookie ?? ''
      assert.ok(u.protocol === 'https:' && u.hostname.endsWith('.bilibili.com') && init.redirect === 'error', url)
      asked.push({ url, cookie })
      const answer = answers[u.pathname](u, cookie)
      if (answer instanceof Error) throw answer
      return typeof answer === 'number' ? new Response('', { status: answer }) : Response.json(answer)
    },
    connect(url) { const socket = new FakeSocket(); sockets.push({ url, socket }); return socket as unknown as ChatSocket },
    load: () => disk.text, save: async (text) => { if (disk.works) disk.text = text || null; return disk.works },
  })
  const events = new EventEmitter()
  const page = {
    send: (channel: string, ...args: unknown[]) => { if (channel === 'livliv:bilibili-state') states.push(args[0] as BilibiliState); else rooms.push(args as [string, BilibiliRoomEvent]) },
    isDestroyed: () => false, on: (event: string, f: () => void) => { events.on(event, f) },
  }
  /** promises settle, then time passes */
  const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); await new Promise((resolve) => setImmediate(resolve)); for (let i = 0; i < 60; i++) await Promise.resolve() }
  const after = async (ms: number) => { await settle(); t.mock.timers.tick(ms); await settle() }
  return { host, page, events, asked, sockets, rooms, states, answers, disk, settle, after, types: () => rooms.map(([, e]) => e.type) }
}
const account = (more = {}) => JSON.stringify({ uid: 42, sessdata: SESSION, expires: 0, name: '主播', ...more })

test('signed out: the room is entered as a visitor, its chat told to the page, with heartbeats', async (t) => {
  const w = world(t)
  assert.deepEqual(w.host.state(w.page), { account: null, kept: true, ended: false, login: null })
  for (const [id, room] of [['a b', '6'], ['r', 'x'], [7, '6']]) assert.equal(w.host.open(w.page, id, room), false)
  assert.equal(w.host.open(w.page, 'r1', '6'), true); await w.settle()
  assert.equal(w.sockets[0].url, 'wss://one.chat.bilibili.com/sub')
  const { socket } = w.sockets[0]; socket.open(); await w.settle()
  assert.deepEqual(JSON.parse(socket.sent[0].body), { uid: 0, roomid: 5440, protover: 2, platform: 'web', type: 2, key: 'guest' })
  assert.deepEqual(socket.sent.map((p) => p.operation), [AUTH, HEARTBEAT])
  socket.emit('message', batch(encode(MESSAGE, JSON.stringify(danmu('小明', '你好', 'x1')))))
  assert.deepEqual(w.rooms, [['r1', { type: 'on' }], ['r1', { type: 'said', user: '小明', text: '你好', id: 'x1' }]])
  await w.after(BEAT); assert.equal(socket.sent.length, 3)
  assert.ok(w.asked.every((a) => !a.cookie))
  w.host.close('other'); assert.equal(socket.gone, false)
  w.host.close('r1'); assert.equal(socket.gone, true)
  socket.emit('message', encode(MESSAGE, JSON.stringify(danmu('小明', '还在吗')))); await w.after(120_000)
  assert.equal(w.rooms.length, 2, 'nothing after it is closed'); assert.equal(w.sockets.length, 1)
})

test('signed in: the account and the signature go to Bilibili, and only there; the page never sees the session', async (t) => {
  const w = world(t, account())
  assert.deepEqual(w.host.state(w.page).account, { name: '主播' })
  w.host.open(w.page, 'r1', '6'); await w.settle()
  const { socket, url } = w.sockets[0]; socket.open(); await w.settle()
  assert.deepEqual(JSON.parse(socket.sent[0].body), { uid: 42, buvid: 'VISITOR-1infoc', roomid: 5440, protover: 2, platform: 'web', type: 2, key: 'member' })
  const info = w.asked.find((a) => a.url.includes('getDanmuInfo'))!
  assert.match(info.url, /[?&]wts=1700000000&w_rid=[0-9a-f]{32}$|w_rid=[0-9a-f]{32}/)
  assert.equal(info.cookie, `SESSDATA=${SESSION}; DedeUserID=42; buvid3=VISITOR-1infoc`)
  assert.ok(!url.includes(SESSION) && w.asked.every((a) => !a.url.includes(SESSION)))
  assert.ok(!JSON.stringify([w.rooms, w.states, w.host.state(w.page)]).includes('secret'))
})

test('drops, refusals and silence are tried again after 2, 4, 8 … s, on the next server; a room that was on starts over', async (t) => {
  assert.deepEqual([1, 2, 3, 5, 6, 20].map(retryWait), [2000, 4000, 8000, 32000, 60000, 60000])
  const w = world(t)
  w.host.open(w.page, 'r1', '6'); await w.settle()
  w.sockets[0].socket.emit('error', new Error('ECONNRESET')); await w.settle()
  assert.deepEqual(w.rooms.at(-1)![1], { type: 'retrying', why: 'network' })
  await w.after(1999); assert.equal(w.sockets.length, 1)
  await w.after(1); assert.equal(w.sockets.length, 2); assert.equal(w.sockets[1].url, 'wss://two.chat.bilibili.com/sub')
  w.sockets[1].socket.emit('open'); w.sockets[1].socket.emit('message', encode(AUTH_REPLY, '{"code":-101}')); await w.settle()
  assert.deepEqual(w.rooms.at(-1)![1], { type: 'retrying', why: 'server' }); assert.equal(w.sockets[1].socket.gone, true)
  await w.after(4000); assert.equal(w.sockets.length, 3)
  await w.after(AUTH_WAIT); assert.deepEqual(w.rooms.at(-1)![1], { type: 'retrying', why: 'server' }, 'no answer')
  await w.after(8000); w.sockets[3].socket.open(); await w.settle(); assert.equal(w.types().at(-1), 'on')
  for (let i = 0; i < 3; i++) await w.after(BEAT)
  assert.equal(w.types().at(-1), 'retrying', 'silent'); await w.after(2000); assert.equal(w.sockets.length, 5)
})

test('Bilibili limiting requests is not a missing room: it is tried again; a missing room is not', async (t) => {
  const w = world(t), fine = w.answers['/room/v1/Room/room_init']
  for (const answer of [412, { code: -352 }, { code: -412 }]) {
    w.answers['/room/v1/Room/room_init'] = () => answer
    w.host.open(w.page, 'r1', '6'); await w.settle()
    assert.deepEqual(w.rooms.at(-1)![1], { type: 'retrying', why: 'limited' })
  }
  w.answers['/room/v1/Room/room_init'] = fine; await w.after(2000); assert.equal(w.sockets.length, 1)
  w.host.open(w.page, 'r2', '404'); await w.settle(); assert.deepEqual(w.rooms.at(-1), ['r2', { type: 'no-room' }])
  const before = w.asked.length; await w.after(120_000); assert.equal(w.asked.length, before)
})

test('a server outside bilibili.com is never connected to', async (t) => {
  const w = world(t)
  for (const host of ['evil.example', 'bilibili.com.evil.example', 'evil.example/x.bilibili.com', 'a@evil.example#.bilibili.com']) {
    w.answers['/room/v1/Danmu/getConf'] = () => ({ code: 0, data: { token: 'guest', host_server_list: [{ host }] } })
    w.host.open(w.page, 'r1', '6'); await w.settle()
    assert.deepEqual(w.rooms.at(-1)![1], { type: 'retrying', why: 'server' }, host)
  }
  assert.equal(w.sockets.length, 0)
})

test('signing in by QR code: shown, scanned, confirmed, kept, and the open room entered again as the streamer', async (t) => {
  const w = world(t), poll = '/x/passport-login/web/qrcode/poll'
  w.host.open(w.page, 'r1', '6'); await w.settle(); w.sockets[0].socket.open(); await w.settle()
  assert.deepEqual(w.host.login(w.page).login, { step: 'starting' }); await w.settle()
  assert.deepEqual(w.states.at(-1)!.login, { step: 'waiting', link: 'https://account.bilibili.com/h5/scan?qrcode_key=k1' })
  await w.after(POLL); w.answers[poll] = () => ({ code: 0, data: { code: 86090 } })
  await w.after(POLL); await w.after(POLL); assert.deepEqual(w.states.at(-1)!.login, { step: 'scanned' })
  w.answers[poll] = () => ({ code: 0, data: { code: 0, url: `https://passport.biligame.com/crossDomain?DedeUserID=42&Expires=1800000000&SESSDATA=${SESSION}&bili_jct=csrf-token` } })
  await w.after(POLL)
  assert.deepEqual(w.states.at(-1), { account: { name: '主播' }, kept: true, ended: false, login: null })
  assert.deepEqual(JSON.parse(w.disk.text!), { uid: 42, sessdata: SESSION, expires: 1_800_000_000_000, name: '主播' })
  assert.ok(!w.disk.text!.includes('csrf-token'), 'the token posting needs is not kept')
  assert.equal(w.sockets[0].socket.gone, true); assert.equal(w.types().at(-1), 'connecting')
  w.sockets[1].socket.open(); assert.equal(JSON.parse(w.sockets[1].socket.sent[0].body).uid, 42)
  assert.ok(!JSON.stringify([w.states, w.rooms]).includes('secret'))
  // signed out: forgotten here, and the room read as a visitor
  assert.equal(w.host.signOut().account, null); await w.settle()
  assert.equal(w.disk.text, null); w.sockets[2].socket.open(); assert.equal(JSON.parse(w.sockets[2].socket.sent[0].body).uid, 0)
})

test('a QR code runs out, is cancelled, or fails; without system encryption the sign-in lasts until the app closes', async (t) => {
  const w = world(t), poll = '/x/passport-login/web/qrcode/poll'
  w.host.login(w.page); await w.settle(); w.answers[poll] = () => ({ code: 0, data: { code: 86038 } })
  await w.after(POLL); assert.deepEqual(w.states.at(-1)!.login, { step: 'expired' })
  // a poll or two lost is asked again; three in a row and it has failed
  w.answers[poll] = () => new Error('offline'); w.host.login(w.page); await w.settle()
  for (let n = 1; n < MISSES; n++) { await w.after(POLL); assert.equal(w.states.at(-1)!.login?.step, 'waiting') }
  await w.after(POLL); assert.deepEqual(w.states.at(-1)!.login, { step: 'failed', why: 'network' })
  let lost = 1
  w.answers[poll] = () => lost-- > 0 ? new Error('offline') : { code: 0, data: { code: 86090 } }; w.host.login(w.page); await w.after(POLL); await w.after(POLL)
  assert.deepEqual(w.states.at(-1)!.login, { step: 'scanned' })
  w.answers[poll] = () => ({ code: 0, data: { code: 0, url: 'https://x/?nothing=1' } }); w.host.login(w.page); await w.after(POLL); assert.deepEqual(w.states.at(-1)!.login, { step: 'failed', why: 'refused' })
  w.host.login(w.page); await w.settle(); const polls = w.asked.length
  assert.equal(w.host.cancelLogin().login, null); await w.after(60_000); assert.equal(w.asked.length, polls)
  w.disk.works = false
  w.answers[poll] = () => ({ code: 0, data: { code: 0, url: `https://x/?DedeUserID=42&SESSDATA=${SESSION}` } }); w.host.login(w.page); await w.after(POLL)
  assert.deepEqual(w.states.at(-1), { account: { name: '主播' }, kept: false, ended: false, login: null })
})

test('a sign-in that ran out or was ended elsewhere is forgotten, and the room read signed out', async (t) => {
  const w = world(t, account({ sessdata: 'old-session' }))
  w.host.open(w.page, 'r1', '6'); await w.settle()
  assert.deepEqual([w.states.at(-1)!.account, w.states.at(-1)!.ended, w.disk.text], [null, true, null])
  w.sockets[0].socket.open(); assert.equal(JSON.parse(w.sockets[0].socket.sent[0].body).key, 'guest')
  t.mock.timers.reset()
  const late = world(t, account({ expires: 1_600_000_000_000 }))
  assert.deepEqual([late.host.state(late.page).account, late.host.state(late.page).ended], [null, true])
})

test('the page reloads or closes: its room and its QR code go with it', async (t) => {
  const w = world(t)
  w.host.open(w.page, 'r1', '6'); w.host.login(w.page); await w.settle(); w.sockets[0].socket.open()
  w.events.emit('did-start-loading'); await w.settle()
  const asked = w.asked.length; assert.equal(w.sockets[0].socket.gone, true)
  await w.after(120_000); assert.equal(w.asked.length, asked); assert.equal(w.host.state(w.page).login, null)
})
