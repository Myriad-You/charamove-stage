// The Stage editor's own title bar in the real app: the top bar starts beside the window's buttons and moves the window
// but not where something is to be pressed; a preview keeps a strip above the picture; zooming keeps the buttons in the
// middle; at the smallest window nothing in it overlaps, in every language; the page shown when the site can't be
// reached can be moved too. An output window has none.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '../../stage/node_modules/playwright-core/index.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), artifacts = await mkdtemp(join(tmpdir(), 'stage-title-bar-')), errors = []
const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'application/json' }).end('{"signed_in":false,"available":false}'))
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let app
// its own limit: the app it opened never stays behind
const limit = setTimeout(async () => { console.error('over its time'); await app?.evaluate(({ app }) => app.exit(1)).catch(() => {}); process.exit(1) }, 90000)
try {
  app = await electron.launch({
    executablePath: join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
    args: [root, '--app=stage', '--user-data=' + join(artifacts, 'profile'), `--api=http://127.0.0.1:${server.address().port}`, '--stage-dir=' + process.env.STAGE_TEST_RESOURCES], timeout: 30000,
  })
  const page = await app.firstWindow(); page.setDefaultTimeout(20000); page.on('pageerror', (error) => errors.push(error.message))
  const buttons = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getWindowButtonPosition())
  const buttonsAt = async (y) => { for (let i = 0; i < 40 && (await buttons()).y !== y; i++) await page.waitForTimeout(100); assert.equal((await buttons()).y, y) }
  const look = () => page.evaluate(() => {
    const region = (selector) => { const e = document.querySelector(selector); return e && getComputedStyle(e).webkitAppRegion }
    const parts = [...document.querySelectorAll('.topbar .brand-home, .topbar .scene-switcher > *, .topbar .seg.mode, .topbar .right > *')].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect())
    return {
      bar: region('.topbar'), button: region('.topbar .output-button'), name: region('.topbar .name'), modes: region('.topbar .seg.mode'),
      left: parts[0]?.left, overlaps: parts.filter((p, i) => i && p.left < parts[i - 1].right - 1).length, right: parts.at(-1)?.right <= innerWidth, top: document.querySelector('.app')?.getBoundingClientRect().top,
    }
  })
  await page.locator('.topbar').waitFor()
  await page.evaluate(() => { localStorage.setItem('livliv-stage:coached', '1'); window.__stage.store.set({ name: 'A rather long name for a stage' }) })
  let now = await look()
  assert.deepEqual([now.bar, now.button, now.name, now.modes], ['drag', 'no-drag', 'no-drag', 'no-drag'])
  assert.ok(now.left > 80, `beside the window's buttons: ${now.left}`); await buttonsAt(21)

  // with 更多 open a press on the bar is the page's, not the window's, so that it closes
  await page.locator('.more-button').click(); await page.locator('.more-menu .dropdown').waitFor(); assert.equal((await look()).bar, 'no-drag')
  await page.keyboard.press('Escape'); await page.locator('.more-menu .dropdown').waitFor({ state: 'detached' }); assert.equal((await look()).bar, 'drag')

  // a preview, and back
  await page.evaluate(() => window.__stage.store.setMode('show')); await page.locator('.app.show').waitFor(); await buttonsAt(10)
  assert.equal((await look()).top, 34)
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.app'), '::before').webkitAppRegion), 'drag')
  await page.evaluate(() => window.__stage.store.setMode('edit')); await page.locator('.topbar').waitFor(); await buttonsAt(21)
  assert.equal((await look()).top, 0)

  // full screen has no window buttons, and no room for them, nor a strip above a preview
  const full = async (on) => { await app.evaluate(({ BrowserWindow }, on) => BrowserWindow.getAllWindows()[0].setFullScreen(on), on); await page.waitForFunction((on) => document.documentElement.classList.contains('full-screen') === on, on); await page.waitForTimeout(800) }
  await full(true); assert.ok((await look()).left < 30, 'the room of the buttons is taken back')
  await page.evaluate(() => window.__stage.store.setMode('show')); await page.locator('.app.show').waitFor(); assert.equal((await look()).top, 0)
  await page.reload(); await page.locator('.topbar').waitFor(); await page.waitForFunction(() => document.documentElement.classList.contains('full-screen'))
  await full(false); assert.ok((await look()).left > 80); await buttonsAt(21)

  // minimised with nothing on, the characters are drawn as seldom as hidden ones; a recording has them in full again
  await page.evaluate(() => { const { store } = window.__stage; store.setMode('edit') })
  if (!await page.evaluate(() => window.__stage.actors.size)) await page.locator('.start-page .goal-tile').first().locator('.goal-main').click()
  await page.waitForFunction(() => [...window.__stage.actors.values()].some((a) => a.status === 'ready'))
  // (what the window says of itself is a stand-in: a test's window may not be let minimise)
  const minimised = (on, event = on ? 'minimize' : 'restore') => app.evaluate(({ BrowserWindow }, [on, event]) => { const win = BrowserWindow.getAllWindows()[0]; win.isMinimized = () => on; win.emit(event) }, [on, event]), rate = (seldom) => page.waitForFunction((seldom) => [...window.__stage.actors.values()].every((a) => (a.player.maxFrameRate === 16) === seldom), seldom)
  await minimised(true); await rate(true)
  await page.evaluate(() => window.__stage.rec.start({ mic: false, talk: false })); await rate(false)
  await page.evaluate(() => window.__stage.rec.stop()); await rate(true)
  await minimised(false); await rate(false)
  // Windows brings a full-screen window back with this event alone
  await minimised(true); await rate(true); await minimised(false, 'enter-full-screen'); await rate(false)
  await app.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows()[0]; delete win.isMinimized; win.emit('leave-full-screen') })

  // zoomed: a taller bar, its buttons in its middle
  const zoom = (factor) => app.evaluate(({ BrowserWindow }, factor) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor), factor)
  await zoom(1.25); await buttonsAt(28); await zoom(1); await buttonsAt(21)

  for (const [width, height] of [[1100, 700], [1400, 800]]) for (const locale of ['zh-Hans', 'zh-Hant', 'en', 'ja']) {
    await app.evaluate(({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows()[0].setSize(width, height), [width, height])
    await page.evaluate((locale) => localStorage.setItem('livliv-stage:locale', locale), locale); await page.reload(); await page.locator('.topbar').waitFor()
    await page.waitForFunction((width) => innerWidth === width, width)
    now = await look(); assert.equal(now.overlaps, 0, `${locale} at ${width}`); assert.ok(now.right, `${locale} at ${width}: all of it in the window`)
  }

  // an output window keeps no bar of the page's
  const [output] = await Promise.all([app.waitForEvent('window'), page.evaluate(() => { window.open('/?output=1', '_blank', 'width=960,height=540') })])
  await output.waitForLoadState(); assert.equal(await output.evaluate(() => document.documentElement.classList.contains('title-bar')), false); await output.close()

  // the site can't be reached
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.emit('did-fail-load', {}, -106, '', '', true) })
  await page.waitForURL(/^data:/); await buttonsAt(10)
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('body > div')).webkitAppRegion), 'drag')
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, artifacts }))
} finally { clearTimeout(limit); await app?.evaluate(({ app }) => app.exit(0)).catch(() => {}); server.close() }
