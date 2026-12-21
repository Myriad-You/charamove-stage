// Bilibili's chat through blivechat in LivLiv Stage (against a stand-in blivechat): its folder is chosen, the plugin put
// there and run as blivechat runs it, the room it has open reaches the editor with its chat and gifts; neither the token
// nor the streamer's identity code does. Pictures of each step are kept in the folder the report names.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '../../stage/node_modules/playwright-core/index.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), artifacts = await mkdtemp(join(tmpdir(), 'stage-blivechat-'))
const { WebSocketServer } = createRequire(import.meta.url)('ws')
const TOKEN = 'aB3'.repeat(10) + 'f0', CODE = 'IDENTITY-CODE', extra = { roomId: 6, roomKey: { type: 2, value: CODE } }
const folder = join(artifacts, 'blivechat'), own = join(folder, 'data', 'plugins', 'stage-chat')
await mkdir(join(folder, 'data', 'plugins'), { recursive: true }); await writeFile(join(folder, 'blivechat.exe'), '')
const errors = [], logs = []
let app, line, rooms = []
const allowed = (request) => request.headers.authorization === `Bearer ${TOKEN}`
const blivechat = createServer((request, response) => response.writeHead(allowed(request) ? 200 : 403).end(JSON.stringify({ rooms })))
new WebSocketServer({ server: blivechat, path: '/api/plugin/websocket', verifyClient: ({ req }) => allowed(req) }).on('connection', (socket) => { line = socket; tell(1, {}) })
const tell = (cmd, data) => line.send(JSON.stringify({ cmd, data, extra }))
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
const livliv = createServer((_, response) => response.writeHead(200, { 'content-type': 'application/json' }).end('{"signed_in":false,"available":false}'))
try {
  const api = `http://127.0.0.1:${await listen(livliv)}`, port = await listen(blivechat)
  app = await electron.launch({
    executablePath: join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
    args: [root, '--app=stage', '--user-data=' + join(artifacts, 'profile'), '--api=' + api, '--stage-dir=' + process.env.STAGE_TEST_RESOURCES], timeout: 30000,
  })
  for (const stream of [app.process().stdout, app.process().stderr]) stream.on('data', (data) => logs.push(String(data)))
  const page = await app.firstWindow(); page.setDefaultTimeout(20000); page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (m) => logs.push(m.text()))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setAudioMuted(true))
  await page.evaluate(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
  await page.reload(); await page.waitForFunction(() => !!window.__stage)
  const tile = page.locator('.start-page .goal-tile', { hasText: 'AI 来开播' })
  if (await tile.isVisible().catch(() => false)) await tile.click()
  const close = page.locator('.popover.checklist [data-close]')
  if (await close.isVisible().catch(() => false)) await close.click()
  await page.locator('.start-options-button, button[title="开始选项"], button[aria-label="开始选项"]').first().click()
  const panel = page.locator('.start-options .audience-panel'); await panel.scrollIntoViewIfNeeded()
  let shots = 0
  const picture = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(artifacts, `${++shots} ${name}.png`) }) }
  const pick = (path) => app.evaluate(({ dialog }, path) => { dialog.showOpenDialog = async () => ({ canceled: !path, filePaths: path ? [path] : [] }) }, path)

  await panel.getByRole('button', { name: 'blivechat', exact: true }).click()
  const connect = panel.getByRole('button', { name: '连接', exact: true }), choose = panel.getByRole('button', { name: '选择 blivechat 文件夹', exact: true })
  await choose.waitFor(); assert.ok(await connect.isDisabled(), 'nothing to connect to yet'); await picture('还没装插件')
  await pick(artifacts); await choose.click(); await panel.getByText('这不是 blivechat 的文件夹', { exact: false }).waitFor()
  await pick(folder); await choose.click(); await panel.getByText('插件装好了，重启 blivechat 后生效', { exact: true }).waitFor(); await picture('装好插件')
  await connect.click(); await panel.getByText('等待 blivechat 启动…', { exact: true }).waitFor()

  // blivechat starts: it runs the plugin's command; a room is opened there
  const { run } = JSON.parse(await readFile(join(own, 'plugin.json'), 'utf8'))
  spawnSync(run, { shell: true, cwd: own, env: { ...process.env, BLC_PORT: String(port), BLC_TOKEN: TOKEN } })
  await panel.getByText('已找到 blivechat。', { exact: false }).waitFor(); await picture('等直播间')
  rooms = [extra]; tell(3, { isSuccess: true }); await panel.getByText('已连接 live.bilibili.com/6', { exact: false }).waitFor()
  assert.equal(await panel.getByText('插件装好了，重启 blivechat 后生效', { exact: true }).count(), 0)
  await page.locator('.audience-throws > summary').click()
  await page.getByLabel('启用观众投喂', { exact: true }).locator('..').click()
  await panel.getByText('礼物和醒目留言（电池）', { exact: true }).waitFor()
  tell(50, ['', 1, '小明', 0, '主播晚上好', 0, 0, 1, 0, 1, 0, 'a', '', 0, [], [], 'u', '', 0])
  tell(53, { id: 's', authorName: '小红', price: 30, content: '唱首歌吧' })
  await panel.getByText('主播晚上好', { exact: true }).waitFor(); await panel.getByText('唱首歌吧', { exact: true }).waitFor(); await picture('收到弹幕')

  const reach = await page.evaluate(async () => JSON.stringify([{ ...localStorage }, document.body.innerText, await window.livlivDesktop.blivechat.get()]))
  for (const secret of [TOKEN, CODE]) assert.ok(!reach.includes(secret) && !logs.some((l) => l.includes(secret)), 'kept from the page and the logs')
  // taken out again: the line is let go and nothing is left in blivechat
  await panel.getByRole('button', { name: '移除插件', exact: true }).click(); await choose.waitFor()
  assert.ok(!existsSync(own)); await panel.getByText('等待 blivechat 启动…', { exact: true }).waitFor()
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, artifacts }))
} catch (error) {
  await app?.windows()[0]?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {})
  console.error('artifacts', artifacts, errors); throw error
} finally { await app?.close().catch(() => {}); for (const server of [blivechat, livliv]) { server.closeAllConnections(); server.close() } }
