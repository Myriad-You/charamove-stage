// The output window as the editor opens it: it copies the characters the editor drew (src/output/pictures.ts). No
// character, model or WebGL context of its own; the same pixels, however small the editor shows them; a prop on a
// character follows it; another kind of model shows on the same canvas; an editor that reloads is found again; and one
// that is another tab from now on is followed too.
// (An output opened by its address draws for itself: figure, props, throws… test that one.)
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(tmpdir(), 'stage-output-copy-')), report = { artifacts }, errors = []
let server, browser, page, output
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => {
    // a popup with an opener keeps one window from its first, blank document (no storage of its own to set) to its page,
    // and this runs only in the first
    if (location.protocol !== 'about:') { localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans') }
    window.__contexts = 0
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) { if (/webgl/.test(kind)) window.__contexts++; return get.call(this, kind, ...more) }
  })
  await context.route('**/*', (route) => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || /^(blob|data):/.test(route.request().url()) ? route.continue() : route.abort())
  page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter, localModels } = await import('/src/scene.ts'), { keep, putAsset } = await import('/src/vault.ts'), { cacheAsset } = await import('/src/assets.tsx')
    const picture = async (w, h, color) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); return c.convertToBlob() }
    const png = await picture(80, 120, '#3388ee'), files = new Map([['closed.png', png], ['open.png', png]])
    localModels.set('flat', files); await keep({ key: 'flat', name: 'Flat', format: 'png', at: Date.now() }, files)
    const vrm = new Map([['model.vrm', await (await fetch('/test/fixtures/avatar.vrm')).blob()]])
    localModels.set('vrm', vrm); await keep({ key: 'vrm', name: 'VRM', format: 'vrm', at: Date.now() }, vrm)
    const scene = { ...emptyScene(), width: 1920, height: 1080, background: '#fff', name: 'Copy' }
    const refs = [{ type: 'files', key: 'flat', format: 'png' }, { type: 'url', url: '/characters/k01/' }, { type: 'files', key: 'vrm', format: 'vrm' }]
    scene.items = refs.map((model, i) => ({ ...newCharacter(scene, ['Flat', 'Stella', 'VRM'][i], model), id: 'c' + i, driver: 'auto', lines: 'none', shadow: false, mirror: i === 1, x: 60 + 620 * i, y: 200, w: 540, h: 810 }))
    const asset = { key: 'hat', name: 'Hat', blob: await picture(90, 30, '#ed244a') }; await putAsset(asset)
    scene.items.push({ id: 'hat', kind: 'image', name: 'Hat', asset: 'hat', url: cacheAsset(asset), x: 800, y: 220, w: 180, h: 60 })
    store.replace(scene); store.select('hat')
  })
  const ready = () => page.waitForFunction(() => window.__stage.actors.size === 3 && [...window.__stage.actors.values()].every((a) => a.status === 'ready' && a.player.getAnchor('head')))
  await ready(); await page.getByLabel('跟随角色', { exact: true }).selectOption('c1')

  const { name, opener } = await (async () => {
    const popup = page.waitForEvent('popup')
    await page.evaluate(async () => { const { openOutput } = await import('/src/link.ts'), s = window.__stage.store.get(); openOutput(s.width, s.height, false) })
    output = await popup; output.on('pageerror', (e) => errors.push('output: ' + e.message))
    await output.waitForSelector('canvas.character')
    return output.evaluate(() => ({ name: window.name, opener: !!window.opener }))
  })()
  assert.deepEqual([name, opener], ['', true])
  /** every character canvas of the output has something on it */
  const shown = () => output.waitForFunction(() => { const all = [...document.querySelectorAll('canvas.character')]; return all.length === 3 && all.every((c) => c.width > 0 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0)) })
  await shown()

  // nothing of its own: no characters, no WebGL
  report.own = await output.evaluate(() => ({ actors: window.__stage.actors.size, contexts: window.__contexts, badges: document.querySelectorAll('.badge').length }))
  assert.deepEqual(report.own, { actors: 0, contexts: 0, badges: 0 })

  // the editor's stage is zoomed out, and still draws them at the scene's own pixels for the output to copy
  report.sizes = await output.evaluate(() => [...document.querySelectorAll('canvas.character')].map((c) => [c.width, c.height]))
  assert.deepEqual(report.sizes, [[540, 810], [540, 810], [540, 810]])
  assert.ok(await page.evaluate(() => document.querySelector('canvas.character').getBoundingClientRect().width) < 400)

  // the same pixels as the editor's last frame, and the prop where the editor has it
  const still = async (angle) => page.evaluate((angle) => { for (const a of window.__stage.actors.values()) { a.player.pause(); const p = a.player.getPose(); Object.assign(p.params, { angleX: angle, angleZ: angle }); a.follow(p); a.follow(p) } }, angle)
  const different = () => output.evaluate(() => [...document.querySelectorAll('canvas.character')].map((c, i) => {
    const from = window.opener.document.querySelectorAll('canvas.character')[i], copy = document.createElement('canvas'); copy.width = from.width; copy.height = from.height
    const g = copy.getContext('2d'); g.drawImage(from, 0, 0)
    if (from.width !== c.width || from.height !== c.height) return -1
    const a = g.getImageData(0, 0, c.width, c.height).data, b = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0; for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) > 2) n++
    return n
  }))
  const hat = (p) => p.evaluate(() => { const r = document.querySelector('.placed.image'), s = r.style; return [parseFloat(s.left) / r.parentElement.clientWidth, parseFloat(s.top) / r.parentElement.clientHeight, s.transform] })
  const sameHat = async () => { const a = await hat(page); await output.waitForFunction((a) => { const r = document.querySelector('.placed.image'); return Math.abs(parseFloat(r.style.left) / r.parentElement.clientWidth - a[0]) < .002 && Math.abs(parseFloat(r.style.top) / r.parentElement.clientHeight - a[1]) < .002 }, a); return a }
  await still(-20); assert.deepEqual(await different(), [0, 0, 0]); const left = await sameHat()
  await still(20); assert.deepEqual(await different(), [0, 0, 0]); const right = await sameHat()
  assert.ok(Math.abs(left[0] - right[0]) > .001 || left[2] !== right[2], 'the prop moved with the character'); report.same = 'the pixels of the editor\'s frame, the prop with it'
  await output.screenshot({ path: join(artifacts, 'output.png') })

  // one hidden while the editor plays gives its canvas up, and the output, which hears of it later (here much later, as the
  // scene goes on changing), never shows the small picture; shown again, neither does it then
  await page.evaluate(() => { for (const a of window.__stage.actors.values()) a.player.play() })
  await output.evaluate(() => {
    window.__small = 0; window.__least = Infinity
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (...a) { draw.apply(this, a); const c = this.canvas; if (c.classList.contains('character')) { if (c.width < 100 && getComputedStyle(c).visibility !== 'hidden') window.__small++; window.__least = Math.min(window.__least, c.width) } }
  })
  await page.evaluate(async () => {
    const s = window.__stage.store, hat = s.get().items.find((i) => i.id === 'hat')
    s.patch('c2', { hidden: true })
    for (let i = 0; i < 75; i++) { await new Promise((r) => setTimeout(r, 20)); s.patch('hat', { rotation: .01 * (i % 2) }) }
    s.patch('hat', { rotation: hat.rotation })
  })
  await output.waitForFunction(() => window.__least < 40); await page.evaluate(() => window.__stage.store.patch('c2', { hidden: false }))
  await output.waitForFunction(() => [...document.querySelectorAll('canvas.character')].every((c) => c.width === 540 && getComputedStyle(c).visibility !== 'hidden'))
  await page.waitForTimeout(300); assert.equal(await output.evaluate(() => window.__small), 0); report.hidden = 'its canvas is given up and never seen small'

  // an output that went quiet for a while hears, once it is back, of a character hidden meanwhile
  const quiet = (on) => output.evaluate((on) => { const p = BroadcastChannel.prototype; window.__post ??= p.postMessage; p.postMessage = on ? () => {} : window.__post }, on), sees = (shown) => output.waitForFunction((shown) => (getComputedStyle(document.querySelectorAll('canvas.character')[2]).visibility !== 'hidden') === shown, shown)
  await quiet(true); await page.evaluate(async () => { const { outputOpen } = await import('/src/link.ts'); while (outputOpen()) await new Promise((r) => setTimeout(r, 100)) }); await page.evaluate(() => window.__stage.store.patch('c2', { hidden: true }))
  await page.waitForTimeout(300); await sees(true); await quiet(false); await sees(false)
  await page.evaluate(() => window.__stage.store.patch('c2', { hidden: false })); await sees(true); report.quiet = 'one that went quiet is told what it missed'

  // another kind of model for the same character
  await page.evaluate(() => { const s = window.__stage.store; s.patch('c0', { model: s.get().items.find((i) => i.id === 'c2').model }) })
  await ready(); await output.waitForFunction(() => { const c = document.querySelector('canvas.character'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let blue = 0, any = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 250) { any++; if (d[k] === 0x33 && d[k + 1] === 0x88 && d[k + 2] === 0xee) blue++ } return any > 0 && blue === 0 })
  report.model = 'a PNG changed for a VRM shows in the output'

  // the editor reloads: the same output window goes on with the new page's characters
  const before = await output.evaluate(() => { window.__same = true; window.__copies = 0; const d = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (...a) { if (this.canvas.classList.contains('character')) window.__copies++; return d.apply(this, a) }; return document.querySelectorAll('canvas.character').length })
  assert.equal(before, 3)
  await page.reload(); await ready(); await output.evaluate(() => { window.__copies = 0 })
  await output.waitForFunction(() => window.__copies >= 9)
  assert.equal(await output.evaluate(() => window.__same), true); await still(10); assert.deepEqual(await different(), [0, 0, 0])
  report.reload = 'an editor that reloaded is found again'

  // another tab goes on with the editing (tabs.ts): this window can't reach it, so it loads again and draws them itself
  const other = await context.newPage(); other.on('pageerror', (e) => errors.push('other: ' + e.message))
  await other.goto('http://127.0.0.1:' + port); await other.getByRole('button', { name: '在这里继续', exact: true }).click()
  await output.waitForFunction(() => !window.__same && window.__stage?.actors.size === 3 && [...window.__stage.actors.values()].every((a) => a.status === 'ready'))
  const pose = () => output.evaluate(() => JSON.stringify([...window.__stage.actors.values()].map((a) => a.lastPose.params))), was = await pose()
  await output.waitForFunction((was) => JSON.stringify([...window.__stage.actors.values()].map((a) => a.lastPose.params)) !== was, was)
  await output.screenshot({ path: join(artifacts, 'taken-over.png') }); report.takenOver = 'edited in another tab: the output draws the characters itself'

  const closed = output.waitForEvent('close'); await other.evaluate(async () => { const { closeOutput } = await import('/src/link.ts'); closeOutput() })
  await closed; output = null
  assert.deepEqual(errors, [])
  await writeFile(join(artifacts, 'results.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2))
} catch (e) {
  await page?.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {}); await output?.screenshot({ path: join(artifacts, 'failure-output.png') }).catch(() => {})
  console.error(artifacts, JSON.stringify(report), errors); throw e
} finally { await browser?.close(); server?.kill('SIGTERM') }
