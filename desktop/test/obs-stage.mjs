// OBS beside LivLiv Stage (against a pretend OBS, fake-obs.cjs): the password typed in 输出到 OBS, Stage's scene made there
// with the output window's own number, the window opened anew and followed, scenes switched from both sides, and the
// stream started and stopped by two presses, never by a script. The password is kept encrypted and reaches neither the
// page nor a log. Pictures of each step are kept in the folder the report names.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '../../stage/node_modules/playwright-core/index.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), artifacts = await mkdtemp(join(tmpdir(), 'stage-obs-'))
const { fakeObs } = createRequire(import.meta.url)('./fake-obs.cjs'), PASSWORD = 'secret-obs-password'
const errors = [], logs = [], obs = await fakeObs({ password: PASSWORD, notReady: 2 })
const livliv = createServer((_, response) => response.writeHead(200, { 'content-type': 'application/json' }).end('{"signed_in":false,"available":false}'))
const until = async (what, why) => { for (let i = 0; i < 150; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 100)) } assert.fail(why) }
let app
try {
  const api = await new Promise((resolve) => livliv.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${livliv.address().port}`)))
  const open = async () => {
    app = await electron.launch({ executablePath: join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
      args: [root, '--app=stage', '--user-data=' + join(artifacts, 'profile'), '--api=' + api, '--stage-dir=' + process.env.STAGE_TEST_RESOURCES], timeout: 30000 })
    for (const stream of [app.process().stdout, app.process().stderr]) stream.on('data', (data) => logs.push(String(data)))
    const page = await app.firstWindow(); page.setDefaultTimeout(20000); page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (m) => logs.push(m.text()))
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setAudioMuted(true))
    await page.evaluate(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
    await page.reload(); await page.waitForFunction(() => !!window.__stage)
    const tile = page.locator('.start-page .goal-tile', { hasText: 'AI 来开播' })
    if (await tile.isVisible().catch(() => false)) await tile.click()
    const close = page.locator('.popover.checklist [data-close]')
    if (await close.isVisible().catch(() => false)) await close.click()
    await page.locator('.output-button').click()
    return [page, page.locator('.output-settings')]
  }
  /** the output windows' numbers, as macOS's captures name them */
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes('output=1')).map((w) => Number(w.getMediaSourceId().split(':')[1])))
  let shots = 0
  const picture = async (page, name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(artifacts, `${++shots} ${name}.png`) }) }

  let [page, panel] = await open()
  await panel.getByText('自动设置 OBS', { exact: true }).waitFor(); await panel.getByText('打开输出窗口。', { exact: true }).waitFor(); await picture(page, '连接 OBS')
  const password = panel.getByLabel('OBS 的 WebSocket 密码', { exact: true }), connect = panel.getByRole('button', { name: '连接', exact: true })
  await panel.locator('.obs-address > summary').click(); await panel.getByLabel('地址', { exact: true }).fill('127.0.0.1:' + obs.port)
  await password.fill('wrong'); await connect.click(); await panel.getByText('密码不对，请重新填写', { exact: true }).waitFor()
  await password.fill(PASSWORD); await connect.click(); await panel.getByText('已连接 OBS 33.0.3', { exact: true }).waitFor()

  // Stage's scene, with the window that was opened for it
  await panel.getByRole('button', { name: '一键设置场景', exact: true }).click()
  await panel.getByText('OBS 里有了场景「LivLiv Stage」。角色声音会和画面一起进 OBS', { exact: true }).waitFor()
  const source = () => obs.inputs.get('LivLiv Stage Window').settings.window, [first] = await windows()
  assert.ok(first > 0); assert.equal(source(), first); assert.equal(obs.scene, 'Mine')
  await picture(page, '场景设好了')
  await panel.getByRole('button', { name: '切到「LivLiv Stage」', exact: true }).click(); await until(() => obs.scene === 'LivLiv Stage', 'switched in OBS')
  // the window closed and opened again has another number: OBS follows it
  await panel.getByRole('button', { name: '关闭输出窗口', exact: true }).click(); await until(async () => (await windows()).length === 0, 'closed')
  await panel.getByRole('button', { name: '打开输出窗口', exact: true }).click(); await until(async () => { const [now] = await windows(); return now && now !== first && source() === now }, 'followed the new window')
  assert.deepEqual([obs.scenes.size, obs.inputs.size], [2, 1])

  // a scene on each side, paired
  obs.scenes.set('休息', []); obs.event('SceneListChanged')
  const ids = await page.evaluate(async () => { const { store } = window.__stage, first = store.get().id, second = store.addScene(true); store.switchScene(first); return [first, second] })
  await panel.locator('.obs-pairs > summary').click()
  const selects = panel.locator('.obs-pairs select'); await until(async () => await selects.count() === 2, 'two of Stage\'s')
  await selects.nth(0).selectOption('LivLiv Stage'); await selects.nth(1).selectOption('休息'); await panel.locator('.obs-pairs').scrollIntoViewIfNeeded(); await picture(page, '镜头对应场景')
  await page.evaluate((id) => window.__stage.store.switchScene(id), ids[1]); await until(() => obs.scene === '休息', 'OBS follows Stage')
  obs.switchTo('LivLiv Stage'); await page.waitForFunction((id) => window.__stage.store.get().id === id, ids[0])

  // on air: a script can't, nor one press; two presses can
  // (in the app's own words: Playwright's count as a press)
  const script = (code) => app.evaluate(({ BrowserWindow }, code) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('output=1')).webContents.executeJavaScript(code), code)
  await until(async () => !await script('navigator.userActivation.isActive'), 'the last press is over')
  assert.equal(await script('window.livlivDesktop.obs.stream(true)'), false)
  await panel.getByRole('button', { name: '用 OBS 开播', exact: true }).click(); await panel.getByText('OBS 现在的场景是「LivLiv Stage」，开播后观众会看到它', { exact: true }).waitFor()
  assert.equal(obs.names('StartStream').length, 0); await panel.locator('.obs-air').scrollIntoViewIfNeeded(); await picture(page, '开播前确认')
  await panel.getByRole('button', { name: '确定开播', exact: true }).click(); await panel.getByText('直播中 01:02:03 · 丢帧 2%', { exact: true }).waitFor(); await picture(page, '直播中')
  await panel.getByRole('button', { name: '停播', exact: true }).click(); await panel.getByRole('button', { name: '确定停播', exact: true }).click()
  await panel.getByRole('button', { name: '用 OBS 开播', exact: true }).waitFor(); assert.deepEqual([obs.names('StartStream').length, obs.names('StopStream').length], [1, 1])

  // the password: encrypted on disk, nowhere else
  const reach = await page.evaluate(async () => JSON.stringify([{ ...localStorage }, window.livlivDesktop.secrets.all(), await window.livlivDesktop.obs.get(), document.body.innerHTML]))
  const files = await Promise.all(['keys.json', 'settings.json'].map((name) => readFile(join(artifacts, 'profile', name), 'utf8').catch(() => '')))
  assert.ok(JSON.parse(files[0]).values.obs)
  for (const where of [reach, ...files, ...logs]) assert.ok(!where.includes(PASSWORD))
  await page.evaluate(() => { window.onbeforeunload = null }); await app.evaluate(({ app }) => app.exit(0)).catch(() => {})

  // the next start finds OBS by itself, with its scene
  ;[page, panel] = await open(); await panel.getByText('已连接 OBS 33.0.3', { exact: true }).waitFor(); await panel.getByRole('button', { name: '重新设置场景', exact: true }).waitFor()
  await panel.getByRole('button', { name: '断开', exact: true }).click(); await panel.getByPlaceholder('密码已保存').waitFor()
  assert.equal(obs.crashed, false); assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, artifacts }))
} catch (error) {
  await app?.windows()[0]?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {})
  console.error('artifacts', artifacts, errors, logs.slice(-8)); throw error
} finally { await app?.evaluate(({ app }) => app.exit(0)).catch(() => {}); await app?.close().catch(() => {}); await obs.close(); livliv.closeAllConnections(); livliv.close() }
