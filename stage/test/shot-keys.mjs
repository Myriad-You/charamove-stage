// The scenes' hotkeys where the desktop app's bridge is stood in for, as Windows writes them: the menu keeps every
// scene's name in sight beside its key and its 转场 switch; 设热键 opens at the scenes' rows with the switch that turns
// hotkeys on in sight, as they start off; and nothing can be saved before the keys are read. The keys themselves:
// desktop/test/stage.mjs.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = process.env.STAGE_SHOT_KEYS_SHOTS || await mkdtemp(join(tmpdir(), 'stage-shot-keys-')), errors = []
await mkdir(artifacts, { recursive: true })
let server, browser
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => {
    if (location.origin === 'null') return
    localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans')
    Object.defineProperty(navigator, 'platform', { get: () => 'Win32' })
    const P = 'Control+Shift+Alt+', all = [...[...'12345'].map((k, i) => ['expr:' + (i + 1), k]), ['mute', 'M'], ...[...'DFGHJK'].map((k, i) => ['shot:' + (i + 1), k]), ...[...'6789'].map((k, i) => ['sound:' + (i + 1), k])]
    window.fake = { on: true, wait: null, saved: [] }
    const list = () => all.map(([cmd, k]) => ({ accelerator: P + k, do: cmd, ok: window.fake.on }))
    window.livlivDesktop = { version: 'test', platform: 'win32', requests: { begin: async () => 'r', cancel: async () => {} }, onCommand: () => () => {}, hotkeys: {
      list: async () => { await window.fake.wait; return list() }, set: async (b) => { window.fake.saved.push(b); return list() },
      enabled: async () => window.fake.on, enable: async (on) => { window.fake.on = on; return list().map((k) => k.do === 'shot:4' ? { ...k, ok: false, why: '被占用' } : k) }, reset: async () => list() } }
  })
  await context.route('**/*', (route) => { const url = route.request().url(); return ['127.0.0.1', 'localhost'].includes(new URL(url).hostname) || /^(blob|data):/.test(url) ? route.continue() : route.abort() })
  const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  const names = ['开场', '聊天', '游戏', '休息一下', '感谢名单', '下播']
  await page.evaluate(async (names) => {
    const { store, emptyScene } = await import('/src/scene.ts')
    store.replace({ ...emptyScene(), name: names[0], items: [{ id: 't', kind: 'text', text: 'x', size: 40, x: 10, y: 10, w: 100, h: 60 }] })
    for (const name of names.slice(1)) { store.addScene(); store.set({ name }) }
  }, names)
  const open = async () => { await page.getByRole('button', { name: '切换镜头', exact: true }).click(); await page.locator('.shot-key').nth(5).waitFor() }
  const cut = () => page.locator('.shot-choice > span:nth-child(2)').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))
  await open(); assert.deepEqual(await page.locator('.shot-key').allTextContents(), [...'DFGHJK'].map((k) => 'Ctrl+Shift+Alt+' + k))
  assert.deepEqual(await cut(), [], 'every name whole'); await page.keyboard.press('Escape')
  // as 整套素材 makes them: each with its curtain
  await page.evaluate(async () => { const { store } = await import('/src/scene.ts'), p = store.project(); store.replaceProject({ ...p, scenes: p.scenes.map((s) => ({ ...s, wipe: { wall: '#88aacc', paper: '#88aacc', line: '#88aacc', fill1: '#88aacc', fill2: '#88aacc', stickers: [] } })) }) })
  await open(); assert.equal(await page.locator('.shot-wipe').count(), 6); await page.screenshot({ path: join(artifacts, 'menu.png') })
  assert.deepEqual(await cut(), [], 'every name whole beside its key and its switch')

  // 设热键 while they are off and not read yet
  await page.evaluate(() => { window.fake.on = false; window.fake.wait = new Promise((done) => { window.fake.read = done }) })
  await page.locator('.shot-hotkeys').click()
  const save = page.getByRole('button', { name: '保存热键', exact: true }); await save.waitFor()
  assert.equal(await save.isDisabled(), true); assert.equal(await page.locator('.hotkey-row').count(), 0)
  await page.evaluate(() => window.fake.read()); await page.getByLabel('镜头 2 · 聊天热键', { exact: true }).waitFor(); assert.equal(await save.isDisabled(), false)
  const seen = await page.evaluate(() => {
    const box = document.querySelector('.settings-body').getBoundingClientRect(), on = document.querySelector('.hotkeys-on'), at = on.getBoundingClientRect(), group = document.querySelector('[data-group=scenes] h4').getBoundingClientRect()
    return { off: !on.querySelector('input').checked, switch: at.top >= box.top - 1 && at.bottom <= box.bottom, onTop: on.contains(document.elementFromPoint(at.left + 20, at.top + at.height / 2)), below: group.top >= at.bottom, near: group.top < box.top + box.height / 2, scrolled: document.querySelector('.settings-body').scrollTop > 0 }
  })
  await page.screenshot({ path: join(artifacts, 'settings.png') })
  assert.deepEqual(seen, { off: true, switch: true, onTop: true, below: true, near: true, scrolled: true })
  // a key changed, then hotkeys turned on: what was typed stays, and is what is saved; the others say how they went
  const chat = page.getByLabel('镜头 2 · 聊天热键', { exact: true }); await chat.fill('Control+Shift+Alt+T'); await page.locator('.hotkeys-on').click()
  await page.locator('.hotkey-row .error').waitFor(); assert.equal(await page.locator('.hotkey-row .error').count(), 1); assert.equal(await chat.inputValue(), 'Control+Shift+Alt+T')
  await save.click(); const saved = await page.evaluate(() => window.fake.saved.at(-1)); assert.equal(saved.length, 16); assert.equal(saved.find((b) => b.do === 'shot:2').accelerator, 'Control+Shift+Alt+T')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ ok: true, artifacts }))
} finally { await browser?.close(); server?.kill() }
