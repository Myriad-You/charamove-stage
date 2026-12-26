import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { _electron as electron } from '../../stage/node_modules/playwright-core/index.mjs'
import { press } from '../../stage/test/press.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const artifacts = await mkdtemp(join(tmpdir(), 'livliv-stage-electron-'))
const pending = new Map(), closed = new Set(), held = [], errors = [], report = { artifacts }
const server = createServer((req, res) => {
  if (req.url.includes('stream')) {
    pending.set(req.url, true); res.writeHead(200, { 'content-type': 'text/plain' }); res.write('first piece')
    const timer = setInterval(() => res.write('next piece'), 100)
    res.on('close', () => { clearInterval(timer); closed.add(req.url) })
  } else if (req.url.includes('hold')) {
    pending.set(req.url, true)
    let body = ''; req.on('data', (chunk) => { body += chunk }); req.on('end', () => held.push(body))
    const timer = setTimeout(() => res.end('too late'), 15000)
    res.on('close', () => { clearTimeout(timer); closed.add(req.url) })
  } else if (req.url.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ signed_in: false, available: false })) }
  else res.end('fixture')
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
let app
const until = async (condition, message, timeout = 2500) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await condition()) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error(message)
}
try {
  app = await electron.launch({ executablePath: join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'), args: [process.env.STAGE_TEST_APP || root, ...(process.env.STAGE_TEST_RESOURCES ? ['--stage-dir=' + process.env.STAGE_TEST_RESOURCES] : []), '--app=stage', `--user-data=${join(artifacts, 'profile')}`, `--api=${origin}`, '--mute'], timeout: 30000 })
  const page = await app.firstWindow(); await page.addInitScript(() => localStorage.setItem('livliv-stage:locale', 'zh-Hans')); await page.reload(); page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('.topbar')
  assert.match(page.url(), /^livliv-stage:\/\/app/)
  for (const [path, target] of [['/hold-model', '/__ai?u=' + encodeURIComponent(origin + '/hold-model')], ['/api/hold-account', '/api/hold-account']]) {
    await page.evaluate(async (target) => { const id = await window.livlivDesktop.requests.begin(), ctrl = new AbortController(); ctrl.signal.addEventListener('abort', () => void window.livlivDesktop.requests.cancel(id)); window.abortProbe = { ctrl, done: fetch(target, { signal: ctrl.signal, headers: { 'x-livliv-request': id, 'x-livliv-ai': '1' } }).then(() => 'done', (e) => e.name) } }, target)
    await until(() => pending.has(path), 'upstream request did not arrive')
    assert.equal(await page.evaluate(async () => { window.abortProbe.ctrl.abort(); return window.abortProbe.done }), 'AbortError')
    await until(() => closed.has(path), 'cancel did not reach upstream ' + path)
  }
  await page.evaluate(async (target) => { const id = await window.livlivDesktop.requests.begin(), ctrl = new AbortController(); ctrl.signal.addEventListener('abort', () => void window.livlivDesktop.requests.cancel(id)); const response = await fetch(target, { signal: ctrl.signal, headers: { 'x-livliv-request': id, 'x-livliv-ai': '1' } }); const reader = response.body.getReader(); await reader.read(); window.abortProbe = { ctrl, done: reader.read().then(() => 'done', (e) => e.name) } }, '/__ai?u=' + encodeURIComponent(origin + '/stream-model'))
  await page.evaluate(() => window.abortProbe.ctrl.abort()); await until(() => closed.has('/stream-model'), 'body cancellation did not reach upstream')
  report.cancellation = 'model and LivLiv HTTP connections close when renderer aborts'
  assert.ok((await page.evaluate(() => window.livlivDesktop.hotkeys.list())).every((b) => !b.ok), 'global hotkeys start off')
  const hotkeys = await page.evaluate(() => window.livlivDesktop.hotkeys.enable(true))
  assert.ok(hotkeys.some((b) => b.do === 'mute' && b.ok))
  assert.ok(!hotkeys.some((b) => b.accelerator.endsWith('+Space')))
  assert.ok(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+M')))
  // each sound effect has a key, by its name
  assert.deepEqual(hotkeys.filter((b) => b.do.startsWith('sound:')).map((b) => b.do + b.accelerator.at(-1)), ['sound:16', 'sound:27', 'sound:38', 'sound:49'])
  // Settings: one emptied and saved has none, its row still there to give it one again
  await page.locator('.topbar .more-button').click(); await page.locator('.topbar button:has(svg.lucide-settings)').click(); await page.locator('.settings').getByText('全局热键', { exact: true }).first().click()
  const drums = page.getByLabel('音效 鼓点热键', { exact: true }), saved = (want) => until(async () => (await page.evaluate(() => window.livlivDesktop.hotkeys.list())).some((b) => b.do === 'sound:2' && b.ok) === want, 'sound hotkey not saved')
  await drums.fill(''); await page.getByRole('button', { name: '保存热键', exact: true }).click(); await saved(false); await drums.fill('Control+Alt+7'); await page.getByRole('button', { name: '保存热键', exact: true }).click(); await saved(true)
  await page.locator('.settings-head button[data-close]').click()
  report.hotkeys = { total: hotkeys.length, registered: hotkeys.filter((b) => b.ok).length }
  // the empty stage is the start page: a goal sets up the stage and opens its checklist
  await page.locator('.start-page .goal-tile', { hasText: '和角色聊天' }).click()
  await page.waitForFunction(() => document.querySelector('canvas.character') && !document.querySelector('.badge'))
  // Use the same dispatch entry point the registered OS shortcut calls, with the editor unfocused.
  await app.evaluate(async ({ app, BrowserWindow }) => { const main = BrowserWindow.getAllWindows()[0]; main.blur(); const load = process.getBuiltinModule('node:module').createRequire(app.getAppPath() + '/package.json'); load('./dist/mainWindow.js').deliverMain({ do: 'mute' }) })
  await page.waitForFunction(() => document.querySelector('.panel input[type="checkbox"]').checked)
  report.backgroundCommand = 'mute reaches the Stage renderer without focusing the editor'
  // the scenes' menu says each one's hotkey; the hotkey goes to the scene with that number, and one there isn't changes nothing
  const hotkey = (cmd) => app.evaluate(({ app }, cmd) => { process.getBuiltinModule('node:module').createRequire(app.getAppPath() + '/package.json')('./dist/mainWindow.js').deliverMain(cmd) }, cmd)
  const shown = () => page.getByLabel('舞台名字').inputValue(), is = (name) => until(async () => await shown() === name, name + ' not shown'), first = await shown(), shotsMenu = page.getByRole('button', { name: '切换镜头', exact: true })
  await page.locator('.popover [data-close]:visible').first().click({ timeout: 2000 }).catch(() => {})
  for (const name of ['游戏', '休息一下']) { await shotsMenu.click(); await page.getByRole('button', { name: '复制当前镜头', exact: true }).click(); await page.getByLabel('舞台名字').fill(name) }
  await is('休息一下'); await hotkey({ do: 'shot', id: '1' }); await is(first); await hotkey({ do: 'shot', id: '9' }); await page.waitForTimeout(300); assert.equal(await shown(), first); await hotkey({ do: 'shot', id: '2' }); await is('游戏')
  await shotsMenu.click(); await page.locator('.shot-key').nth(2).waitFor(); assert.deepEqual((await page.locator('.shot-key').allTextContents()).map((k) => k.at(-1)), ['D', 'F', 'G']); await page.screenshot({ path: join(artifacts, 'shots-menu.png') })
  await page.locator('.shot-hotkeys').click(); await page.getByLabel('镜头 2 · 游戏热键', { exact: true }).waitFor(); await page.screenshot({ path: join(artifacts, 'hotkeys.png') })
  assert.ok(await page.evaluate(() => { const at = document.querySelector('[data-group=scenes]').getBoundingClientRect(), card = document.querySelector('.settings').getBoundingClientRect(); return at.top > card.top && at.top < card.top + card.height / 2 }), 'opened at the scenes')
  await page.locator('.settings-head button[data-close]').click(); await page.locator('.shots-menu').waitFor(); await page.keyboard.press('Escape'); await hotkey({ do: 'shot', id: '1' }); await is(first)
  // a sound effect that comes with Stage is played from the app's own files
  await page.locator('[data-tool=sounds]').click(); const clap = page.locator('.sounds-panel .sound-pad', { hasText: '掌声' }); await clap.click(); await page.waitForTimeout(1500)
  assert.equal(await clap.getAttribute('aria-pressed'), 'true', 'still playing: its file was found'); await clap.click(); assert.equal(await page.locator('.sounds-panel .error').count(), 0); await page.keyboard.press('Escape')
  await page.evaluate((origin) => localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', provider: 'custom', base: origin + '/hold-ai', key: 'test-only', model: 'fixture-model', airi: false })), origin)
  await page.reload(); await page.waitForFunction(() => !document.querySelector('.badge'))
  const privateLine = 'Private desktop marker for the Stage fallback'
  const input = page.getByLabel('你说的话')
  const modelPath = '/hold-ai/chat/completions'
  // the chat starts from its button (the character's first line is held), and what you type cuts in
  await page.locator('.console .start-button').click()
  await until(() => pending.has(modelPath), 'private chat did not reach the model', 15_000)
  await input.fill(privateLine)
  await input.press('Enter')
  await until(() => held.some((body) => body.includes(privateLine)), 'the private line did not reach the model', 15_000)
  closed.delete(modelPath)  // the first line's request closed when the typed line cut in; the stop closes this one
  await press(page.locator('.console').getByRole('button', { name: '结束', exact: true }))
  await until(() => closed.has(modelPath), 'private chat did not cancel the model request')
  pending.delete(modelPath); closed.delete(modelPath)
  await page.evaluate(() => {
    const output = window.scopeProbe = new BroadcastChannel('livliv-stage')
    window.scopeMirrors = []
    output.onmessage = ({ data }) => { if (data.t === 'conv') window.scopeMirrors.push(data.conv) }
    output.postMessage({ t: 'hello' })
  })
  // an output is on: the chat starts public, and nothing from the private conversation reaches the model
  const scopeTag = page.locator('.console .scope-tag')
  await scopeTag.filter({ hasText: '公开对话' }).waitFor()
  assert.equal(await scopeTag.isDisabled(), true, 'private can not be chosen while an output is on')
  const publicLine = 'Said while the output window is open'
  const publicFrom = held.length
  await page.locator('.console .start-button').click()
  await until(() => pending.has(modelPath), 'the public chat did not start', 15_000)
  await input.fill(publicLine)
  await input.press('Enter')
  await until(() => pending.has(modelPath) && held.some((body) => body.includes(publicLine)), 'the public chat did not reach the model', 15_000)
  assert.equal((await scopeTag.innerText()).trim(), '公开对话', 'the running chat is public')
  for (const body of held.slice(publicFrom)) assert.doesNotMatch(body, new RegExp(privateLine), 'no private line reaches the model while an output is on')
  closed.delete(modelPath)
  await press(page.locator('.console').getByRole('button', { name: '结束', exact: true }))
  await until(() => closed.has(modelPath), 'the public chat did not cancel the model request')
  pending.delete(modelPath); closed.delete(modelPath)
  // 直播间: the start page again (the stage name's menu), AI 来开播 on these characters, 开播; a test message from the
  // 直播间 card while live, and the console's 结束
  await page.locator('.scene-switcher > button').click(); await page.locator('.shot-start').click()
  await page.locator('.start-page .goal-tile', { hasText: 'AI 来开播' }).locator('.goal-main').click()
  await page.locator('.popover.checklist footer .primary', { hasText: '开播' }).click()
  await page.locator('.console .room-tag').click()
  // its test message is open already while no 直播间 is connected
  const testChat = page.locator('.live-settings .test-chat'); if (await testChat.getAttribute('open') === null) await testChat.locator('summary').click()
  await page.getByLabel('模拟一条弹幕').fill('test desktop cancellation'); await page.locator('.live-settings').getByRole('button', { name: '发送', exact: true }).click()
  await until(() => pending.has('/hold-ai/chat/completions'), 'live model request did not arrive')
  await press(page.locator('.console').getByRole('button', { name: '结束', exact: true }))
  await until(() => closed.has('/hold-ai/chat/completions'), 'AI stop did not cancel the actual upstream request')
  const mirrors = await page.evaluate(() => {
    window.scopeProbe.postMessage({ t: 'bye' }); window.scopeProbe.close()
    return window.scopeMirrors
  })
  assert.ok(mirrors.length)
  assert.doesNotMatch(JSON.stringify(mirrors), new RegExp(privateLine))
  report.privateScope = 'with the output window open a chat starts public: no private line reaches the model or the output window'
  report.liveCancellation = 'the console\'s 结束 cancels the actual model HTTP request'
  await page.screenshot({ path: join(artifacts, 'ai-setup.png') })
  await page.locator('.live-settings button[aria-label="关闭"]').click()
  await page.getByRole('button', { name: '输出到 OBS', exact: true }).click()
  // templates start on the stage's own background: transparent is one click here
  await page.locator('.output-settings').getByRole('button', { name: '透明背景', exact: true }).click()
  const opened = app.waitForEvent('window'); await page.getByRole('button', { name: '打开输出窗口', exact: true }).click()
  const output = await opened; output.on('pageerror', (e) => errors.push('output: ' + e.message))
  await output.waitForSelector('canvas.character'); await output.waitForFunction(() => !document.querySelector('.badge,.output-wait'))
  await output.screenshot({ path: join(artifacts, 'transparent-output.png') })
  report.output = await app.evaluate(({ BrowserWindow }) => { const output = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('output=1')); return { title: output.getTitle(), background: output.getBackgroundColor(), content: output.getContentSize() } })
  const png = await readFile(join(artifacts, 'transparent-output.png')), idat = []
  for (let at = 8; at < png.length;) { const length = png.readUInt32BE(at); if (png.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length)); at += length + 12 }
  assert.equal(png[25], 6); report.output.cornerAlpha = inflateSync(Buffer.concat(idat))[4]
  assert.equal(report.output.cornerAlpha, 0); await output.close()
  await page.locator('.output-settings button[aria-label="关闭"]').click()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1100, height: 700 }))
  await page.waitForTimeout(300); await page.screenshot({ path: join(artifacts, 'minimum-1100.png') })
  report.clipped = await page.locator('.topbar button,.console button,.panel,.sb-card').evaluateAll((elements) => elements.filter((el) => { const r = el.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight }).map((el) => el.textContent.trim()))
  assert.deepEqual(report.clipped, []); assert.deepEqual(errors, [])
  await writeFile(join(artifacts, 'results.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2))
} catch (error) {
  await writeFile(join(artifacts, 'failure.json'), JSON.stringify({ error: String(error), errors, report, pending: [...pending.keys()], closed: [...closed] }, null, 2))
  for (const page of app?.windows() ?? []) await page.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {})
  throw error
} finally { await app?.close(); server.closeAllConnections(); server.close() }
