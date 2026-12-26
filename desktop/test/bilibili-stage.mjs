// A Bilibili live room in LivLiv Stage (against a stand-in Bilibili): the platform is chosen in the start options, the
// streamer signs in with a QR code, the room's chat, a gift and a membership reach the editor; the sign-in is kept
// encrypted, still there after a restart, seen by the page only as a name, and gone once signed out. Pictures of each
// step are kept in the folder the report names.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '../../stage/node_modules/playwright-core/index.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), artifacts = await mkdtemp(join(tmpdir(), 'stage-bilibili-'))
const require = createRequire(import.meta.url), { WebSocketServer } = require('ws'), { decode, encode } = require('../dist/bilibiliWire.js')
const SESSION = 'secret%2C1800000000%2Cabc*11', IMG = 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png', SUB = 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'
const errors = [], logs = [], cookies = [], joined = [], rooms = []
let app, twitch, phone = 86101
const bilibili = createServer((request, response) => {
  const url = new URL(request.url, 'http://x'), cookie = request.headers.cookie ?? '', member = cookie.includes(`SESSDATA=${SESSION}`)
  if (cookie) cookies.push(cookie)
  const answer = {
    '/room/v1/Room/room_init': () => url.searchParams.get('id') === '6' ? { code: 0, data: { room_id: 7734200 } } : { code: 60004, data: [] },
    '/room/v1/Danmu/getConf': () => ({ code: 0, data: { token: 'guest', host_server_list: [{ host: 'a.chat.bilibili.com' }] } }),
    '/xlive/web-room/v1/index/getDanmuInfo': () => member && url.searchParams.get('w_rid') ? { code: 0, data: { token: 'member', host_list: [{ host: 'a.chat.bilibili.com' }] } } : { code: -352 },
    '/x/frontend/finger/spi': () => ({ code: 0, data: { b_3: 'VISITOR-1infoc' } }),
    '/x/web-interface/nav': () => ({ code: member ? 0 : -101, data: { isLogin: member, ...(member ? { uname: '测试主播' } : {}), wbi_img: { img_url: IMG, sub_url: SUB } } }),
    '/x/passport-login/web/qrcode/generate': () => ({ code: 0, data: { url: 'https://account.bilibili.com/h5/account-h5/auth/scan-web?navhide=1&callback=close&qrcode_key=0123456789abcdef0123456789abcdef&from=', qrcode_key: '0123456789abcdef0123456789abcdef' } }),
    '/x/passport-login/web/qrcode/poll': () => ({ code: 0, data: { code: phone, ...(phone === 0 ? { url: `https://passport.biligame.com/crossDomain?DedeUserID=42&Expires=1900000000&SESSDATA=${SESSION}&bili_jct=posting-token` } : {}) } }),
  }[url.pathname]?.()
  response.writeHead(answer ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(answer ?? {}))
})
new WebSocketServer({ server: bilibili, path: '/sub' }).on('connection', (socket) => {
  rooms.push(socket)
  socket.on('message', (data) => { for (const packet of decode(data)) if (packet.operation === 7) { joined.push(JSON.parse(String(packet.body))); socket.send(encode(8, '{"code":0}')) } })
})
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)))
const livliv = createServer((_, response) => response.writeHead(200, { 'content-type': 'application/json' }).end('{"signed_in":false,"available":false}'))
try {
  const api = await listen(livliv), stand = await listen(bilibili)
  const open = async () => {
    app = await electron.launch({
      executablePath: join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
      args: [root, '--app=stage', '--user-data=' + join(artifacts, 'profile'), '--api=' + api, '--stage-dir=' + process.env.STAGE_TEST_RESOURCES],
      env: { ...process.env, BILIBILI_URL: stand }, timeout: 30000,
    })
    for (const stream of [app.process().stdout, app.process().stderr]) stream.on('data', (data) => logs.push(String(data)))
    const page = await app.firstWindow(); page.setDefaultTimeout(20000); page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (m) => logs.push(m.text()))
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setAudioMuted(true))
    await page.evaluate(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
    await page.reload(); await page.waitForFunction(() => !!window.__stage)
    return page
  }
  /** the start options, where 直播间 asks for a room */
  const options = async (page) => {
    const tile = page.locator('.start-page .goal-tile', { hasText: 'AI 来开播' })
    if (await tile.isVisible().catch(() => false)) await tile.click()
    const close = page.locator('.popover.checklist [data-close]')
    if (await close.isVisible().catch(() => false)) await close.click()
    await page.locator('.start-options-button, button[title="开始选项"], button[aria-label="开始选项"]').first().click()
    await page.locator('.start-options .audience-panel').scrollIntoViewIfNeeded()
    return page.locator('.start-options .audience-panel')
  }
  let shots = 0
  const picture = (page, name) => page.screenshot({ path: join(artifacts, `${++shots} ${name}.png`) })

  let page = await open(), panel = await options(page)
  await panel.getByRole('button', { name: 'Bilibili', exact: true }).click()
  await panel.getByText('没登录 B站：现在几乎收不到弹幕，观众名字也会打码', { exact: true }).waitFor()
  await picture(page, '没登录')
  const input = panel.getByLabel('B站直播间号或地址', { exact: true }), connect = panel.getByRole('button', { name: '连接', exact: true })
  await input.fill('999'); await connect.click()
  await panel.getByText('没有这个直播间，请检查直播间号', { exact: true }).waitFor()
  await input.fill('https://live.bilibili.com/6'); await connect.click()
  await panel.getByText('已连接 live.bilibili.com/6', { exact: false }).waitFor()
  assert.deepEqual([joined.at(-1).uid, joined.at(-1).key, cookies.length], [0, 'guest', 0], 'signed out, nothing of an account is sent')

  // the QR code, scanned and confirmed: the room is entered again as the streamer
  await panel.getByRole('button', { name: '扫码登录', exact: true }).click()
  await panel.getByRole('img', { name: 'B站登录二维码' }).waitFor(); await picture(page, '二维码')
  phone = 86090; await panel.getByText('已扫码，在手机上确认登录', { exact: true }).waitFor()
  phone = 0; await panel.getByText('已登录 B站：测试主播', { exact: true }).waitFor()
  for (let i = 0; i < 100 && joined.at(-1).key !== 'member'; i++) await new Promise((resolve) => setTimeout(resolve, 100))
  assert.deepEqual([joined.at(-1).uid, joined.at(-1).roomid, joined.at(-1).buvid], [42, 7734200, 'VISITOR-1infoc'])
  await panel.getByText('已连接 live.bilibili.com/6', { exact: false }).waitFor()

  // what viewers say and give
  await page.locator('.audience-throws > summary').click()
  await page.getByLabel('启用观众投喂', { exact: true }).locator('..').click()
  await panel.getByText('礼物和醒目留言（电池）', { exact: true }).waitFor()
  assert.equal(await panel.getByText('送订阅', { exact: true }).count(), 0)
  const send = (value) => rooms.at(-1).send(encode(5, JSON.stringify(value)))
  send({ cmd: 'DANMU_MSG', info: [[], '主播晚上好', [1, '小明']] })
  send({ cmd: 'SUPER_CHAT_MESSAGE', data: { id: 1, price: 30, message: '唱首歌吧', user_info: { uname: '小红' } } })
  send({ cmd: 'GUARD_BUY', data: { username: '小李', gift_name: '舰长' } })
  await panel.getByText('主播晚上好', { exact: true }).waitFor(); await panel.getByText('唱首歌吧', { exact: true }).waitFor()
  await picture(page, '已登录收到弹幕')

  // Twitch beside it (a pretend chat server): both read at once, each left by itself
  await page.routeWebSocket(/irc-ws\.chat\.twitch\.tv/, (socket) => {
    twitch = socket
    socket.onMessage((line) => { if (String(line).startsWith('JOIN')) socket.send(':me!me@me.tmi.twitch.tv JOIN #ronni\r\n') })
  })
  await panel.locator('.chat-sources').getByRole('button', { name: 'Twitch', exact: true }).click()
  await panel.getByLabel('Twitch 频道名', { exact: true }).fill('ronni'); await connect.click()
  await panel.getByText('已连接 twitch.tv/ronni', { exact: false }).waitFor()
  await panel.locator('.chat-rooms').getByText('live.bilibili.com/6', { exact: true }).waitFor()
  await panel.getByText('Cheer（Bits） / 礼物和醒目留言（电池）', { exact: true }).waitFor()
  twitch.send('@id=1;display-name=Ronni :ronni!ronni@ronni.tmi.twitch.tv PRIVMSG #ronni :hi from twitch\r\n')
  send({ cmd: 'DANMU_MSG', info: [[], 'B站这边也在', [1, '小明']] })
  await panel.getByText('hi from twitch', { exact: true }).waitFor(); await panel.getByText('B站这边也在', { exact: true }).waitFor()
  await panel.locator('.chat-sources').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await picture(page, '两个平台同时读')
  await panel.getByRole('button', { name: '断开', exact: true }).click()
  await panel.locator('.chat-rooms').getByText('live.bilibili.com/6', { exact: true }).waitFor()
  send({ cmd: 'DANMU_MSG', info: [[], '断开 Twitch 以后', [1, '小明']] }); await panel.getByText('断开 Twitch 以后', { exact: true }).waitFor()
  await panel.locator('.chat-sources').getByRole('button', { name: 'Bilibili', exact: true }).click()

  // kept encrypted, never in the page's reach or a log, sent to Bilibili alone
  const file = await readFile(join(artifacts, 'profile', 'keys.json'), 'utf8')
  assert.ok(JSON.parse(file).values.bilibili && !file.includes('secret'))
  const reach = await page.evaluate(async () => JSON.stringify([{ ...localStorage }, window.livlivDesktop.secrets.all(), await window.livlivDesktop.bilibili.get()]))
  assert.ok(!reach.includes('secret') && !reach.includes('posting-token') && reach.includes('测试主播'), reach)
  assert.ok(cookies.length && cookies.every((cookie) => !cookie.includes('posting-token')))
  await app.close()

  // after a restart: still signed in, the platform and the room still chosen
  page = await open(); panel = await options(page)
  await panel.getByText('已登录 B站：测试主播', { exact: true }).waitFor()
  assert.equal(await panel.getByLabel('B站直播间号或地址', { exact: true }).inputValue(), '6')
  await panel.getByRole('button', { name: '连接', exact: true }).click(); await panel.getByText('已连接 live.bilibili.com/6', { exact: false }).waitFor()
  assert.equal(joined.at(-1).key, 'member')
  // signed out: gone from the file, and the room is read as a visitor
  await panel.getByRole('button', { name: '退出登录', exact: true }).click()
  await panel.getByRole('button', { name: '扫码登录', exact: true }).waitFor()
  for (let i = 0; i < 100 && joined.at(-1).key !== 'guest'; i++) await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(joined.at(-1).uid, 0)
  assert.equal(JSON.parse(await readFile(join(artifacts, 'profile', 'keys.json'), 'utf8')).values.bilibili, undefined)
  assert.deepEqual(errors, []); assert.ok(!logs.some((line) => line.includes('secret')), 'the sign-in is in no log')
  console.log(JSON.stringify({ ok: true, artifacts, rooms: joined.length }))
} catch (error) {
  await app?.windows()[0]?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {})
  console.error('artifacts', artifacts, errors); throw error
} finally { await app?.close().catch(() => {}); for (const server of [bilibili, livliv]) { server.closeAllConnections(); server.close() } }
