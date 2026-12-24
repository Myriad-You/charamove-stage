// The curtain between two scenes, as it goes out: with the output window open the scene changes only once every part of
// its picture is covered; clicked twice, only the last one is ever shown; with nobody watching it is there at once; a
// scene changed in OBS is a plain cut. A video has it too, a project keeps it, and a scene is saved as a picture.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = process.env.STAGE_WIPE_SHOTS || await mkdtemp(join(tmpdir(), 'stage-wipe-')), report = { artifacts }, errors = []
await mkdir(artifacts, { recursive: true })
let server, browser, page, output
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => { if (location.protocol !== 'about:') { localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans') } })
  await context.route('**/*', (route) => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || /^(blob|data):/.test(route.request().url()) ? route.continue() : route.abort())
  page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  // four scenes, each a colour of its own: the first without a curtain, the last see-through
  await page.evaluate(async () => {
    const { store, emptyScene } = await import('/src/scene.ts'), { pictureFile } = await import('/src/assets.tsx')
    const c = new OffscreenCanvas(120, 100), g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 120, 100)
    const sticker = await pictureFile(new File([await c.convertToBlob()], 'sticker.png', { type: 'image/png' }))
    const wipe = { wall: '#0000ff', paper: '#ffffff', line: '#8a5fab', fill1: '#ff00ff', fill2: '#d1bce9', stickers: [{ key: sticker.key, url: sticker.url }] }
    const text = { id: 't', kind: 'text', text: '标题', size: 60, color: '#1f2a44', bg: 'transparent', x: 100, y: 100, w: 300, h: 100 }
    store.replaceProject({ active: 'a', scenes: [['a', '#111111'], ['b', '#222222'], ['c', '#333333'], ['d', 'transparent']].map(([id, background], i) => ({ ...emptyScene(), id, name: id === 'd' ? 'My/cover' : id, width: 640, height: 360, background, items: [{ ...text, id: 't' + id }], ...(i ? { wipe } : {}) })) })
  })
  const shown = () => page.evaluate(() => window.__stage.store.get().id)
  const pick = (name) => page.locator('.shot-choice').filter({ hasText: name }).first()
  const menu = () => page.locator('.scene-switcher > button').click()

  // nobody watching: at once
  await menu(); assert.equal(await page.locator('.shot-wipe').count(), 3, 'only where there is one')
  assert.equal(await page.evaluate(async () => { const { goTo, wipesNow } = await import('/src/cut.ts'); goTo('b'); return window.__stage.store.get().id + wipesNow().length }), 'b0')
  // taken off and put back
  const tick = page.locator('.shot-wipe').first(); await tick.click(); assert.equal(await page.evaluate(() => window.__stage.store.project().scenes[1].wipe.off), true); await tick.click(); assert.equal(await page.evaluate(() => window.__stage.store.project().scenes[1].wipe.off), undefined)
  await page.screenshot({ path: join(artifacts, 'menu.png') }); await page.keyboard.press('Escape'); await page.locator('.shot-wipe').first().waitFor({ state: 'detached' })
  await page.evaluate(() => window.__stage.store.switchScene('a'))

  // the output window, every frame it shows read: the scene behind, and how much of the picture the curtain leaves
  const popup = context.waitForEvent('page'); await page.evaluate(async () => (await import('/src/link.ts')).openOutput(640, 360, false)); output = await popup
  output.on('pageerror', (e) => errors.push('output: ' + e.message)); await output.waitForSelector('.wipe-layer'); await output.waitForFunction(() => document.querySelector('.text-item')); await page.waitForTimeout(1200)
  await output.evaluate(() => {
    window.__frames = []
    const canvas = document.querySelector('.wipe-layer'), stage = canvas.parentElement
    const look = () => {
      let least = 0
      if (canvas.width > 1) { const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data; least = 255; for (let i = 3; i < d.length; i += 4) if (d[i] < least) least = d[i] }
      window.__frames.push([getComputedStyle(stage).backgroundColor, least, canvas.width > 1, performance.now()]); next()
    }
    // asked for once the frame's other callbacks have asked, so it reads each frame after the curtain is drawn in it
    const later = new MessageChannel(), next = () => later.port2.postMessage(0); later.port1.onmessage = () => requestAnimationFrame(look); next()
  })
  /** the scenes shown since, each with the least of the curtain in the first frame that shows it, and
   *  `held`: how long the window had drawn nothing before that frame (ms). A window held up as long as the curtain stands
   *  closed never drew it closed: that says nothing, and it is gone through again */
  const gone = async () => { await output.waitForFunction(() => window.__frames.length > 3 && window.__frames.slice(-3).every((f) => !f[2])) }
  const seen = () => output.evaluate(() => { const f = window.__frames, out = [[f[0][0], null]]; let held = 0; for (let i = 1; i < f.length; i++) if (f[i][0] !== f[i - 1][0]) { out.push([f[i][0], f[i][1]]); held = Math.max(held, f[i][3] - f[i - 1][3]) } window.__frames = f.slice(-1); return { changes: out, held: Math.round(held), drawn: f.filter((x) => x[2]).length, left: f.at(-1)[2] } })
  const rgb = (n) => `rgb(${n}, ${n}, ${n})`
  const watch = async (name, go, to, expected) => {
    for (let tries = 1; ; tries++) {
      await page.evaluate((id) => window.__stage.store.switchScene(id), name === 'one' ? 'a' : 'b'); await gone(); await output.waitForFunction((c) => window.__frames.at(-1)?.[0] === c, expected[0][0]); await seen()
      await go(); await page.waitForFunction((id) => window.__stage.store.get().id === id, to)
      // on a busy machine the window may not have begun yet: nothing drawn isn't the end of it
      await output.waitForFunction((c) => window.__frames.at(-1)?.[0] === c, expected.at(-1)[0]); await gone()
      const was = await seen(); report[name] = { ...was, tries }
      if (was.held > 140 && tries < 12) continue
      assert.deepEqual(was.changes, expected, `${name}: ${JSON.stringify(was)}`); assert.equal(was.left, false, 'gone after'); return
    }
  }
  await watch('one', async () => { assert.equal(await page.evaluate(async () => { (await import('/src/cut.ts')).goTo('b'); return window.__stage.store.get().id }), 'a', 'not yet') }, 'b', [[rgb(17), null], [rgb(34), 255]])
  // from the menu, and another while it closes: the first is never shown. A command from outside goes the same way
  await menu(); await pick('c').click(); await page.waitForFunction(() => window.__stage.store.get().id === 'c')
  await watch('two', async () => assert.deepEqual(await page.evaluate(async () => {
    const { performStageCommand } = await import('/src/control.ts'), { goTo } = await import('/src/cut.ts'), { store } = window.__stage
    goTo('c'); return [performStageCommand({ do: 'scene', id: 'a' }), store.get().id, performStageCommand({ do: 'scene', id: 'nope' }).ok]
  }), [{ ok: true, scene: 'a' }, 'b', false]), 'a', [[rgb(34), null], [rgb(17), 255]])
  // changed the way OBS changes it: a cut
  await page.evaluate(() => window.__stage.store.switchScene('b')); await output.waitForFunction(() => window.__frames.at(-1)?.[0] === 'rgb(34, 34, 34)'); assert.deepEqual((await seen()).changes, [[rgb(17), null], [rgb(34), 0]])

  // a video of it: the first scene, the curtain over all of it with its sticker, the next scene, and nothing left
  const film = await page.evaluate(async () => {
    const { record } = await import('/src/tape.ts'), { goTo, wipesNow } = await import('/src/cut.ts'), { renderTake } = await import('/src/render.ts'), { everyFrame } = await import('/test/media.ts'), { store } = window.__stage
    store.switchScene('a'); const wait = (ms) => new Promise((done) => setTimeout(done, ms)), r = await record(false)
    await wait(500); goTo('c'); while (wipesNow().length) await wait(50); await wait(300); const take = await r.stop(), made = await renderTake(take, 'wipe', () => {}, new AbortController().signal)
    const c = new OffscreenCanvas(640, 360), g = c.getContext('2d', { willReadFrequently: true }), frames = []
    for await (const { canvas } of everyFrame(made.file)) {
      g.drawImage(canvas, 0, 0, 640, 360); const d = g.getImageData(0, 0, 640, 360).data, n = { a: 0, c: 0, wall: 0, red: 0 }
      const near = (i, r, g_, b) => Math.abs(d[i] - r) < 9 && Math.abs(d[i + 1] - g_) < 9 && Math.abs(d[i + 2] - b) < 9
      for (let i = 0; i < d.length; i += 4) { if (near(i, 17, 17, 17)) n.a++; else if (near(i, 51, 51, 51)) n.c++; else if (d[i + 2] > 200) n.wall++; else if (d[i] > 200 && d[i + 1] < 80) n.red++ }
      frames.push([n.a, n.c, n.wall, n.red])
    }
    return { wipes: take.wipes.length, frames }
  })
  const at = film.frames.findIndex((f) => f[1] > 2000), covered = film.frames.filter((f) => f[2] + f[3] > 640 * 360 * .97 && f[0] + f[1] < 300)
  assert.equal(film.wipes, 1); assert.ok(film.frames[0][0] > 200000 && film.frames.at(-1)[1] > 200000 && film.frames.at(-1)[2] < 500, JSON.stringify([film.frames[0], film.frames.at(-1)]))
  assert.ok(covered.length >= 3 && covered.every((f) => f[3] > 3000), `all covered for a moment, its sticker there: ${JSON.stringify(film.frames)}`)
  assert.ok(film.frames.slice(at).every((f) => f[0] < 300), `the first one never back: ${JSON.stringify(film.frames)}`); assert.ok(film.frames.slice(0, at).at(-1)[0] < 300, 'covered as it changes'); report.film = { frames: film.frames.length, covered: covered.length }

  // kept in a project, its sticker with it; one whose picture isn't there any more goes without, and still opens
  const kept = await page.evaluate(async () => {
    const { projectFile, openProject } = await import('/src/project.ts'), { getAsset } = await import('/src/vault.ts'), { store } = window.__stage
    store.setWipe('c', false)
    const project = structuredClone(store.project()); project.scenes[1].wipe.stickers.push({ key: 'gone', url: 'blob:gone' })
    const back = (await openProject(new File([await projectFile(project)], 'x.livstage'))).project.scenes.map((s) => s.wipe), s = back[1].stickers[0]
    return { wipes: back.map((w) => w ? [w.wall, w.stickers.length, !!w.off] : null), blob: (await fetch(s.url)).ok, asset: !!await getAsset(s.key) }
  })
  assert.deepEqual(kept, { wipes: [null, ['#0000ff', 1, false], ['#0000ff', 1, true], ['#0000ff', 1, false]], blob: true, asset: true }); report.kept = kept

  // 存成图片: one click, the stage's size, named as the scene, no label; see-through where the stage is
  await output.close(); await page.evaluate(() => { const { store } = window.__stage; store.switchScene('d'); store.select(null) })
  const wait = page.waitForEvent('download'); await page.getByRole('button', { name: '存成图片', exact: true }).click(); const file = await wait; assert.equal(file.suggestedFilename(), 'My_cover.png')
  await file.saveAs(join(artifacts, 'cover.png'))
  const png = await page.evaluate(async (b64) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), g = new OffscreenCanvas(im.width, im.height).getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let top = 0, words = 0; for (let i = 3; i < d.length; i += 4) { if (d[i]) ((i - 3) / 4 / im.width | 0) < 90 ? top++ : words++ } return [im.width, im.height, top, words > 500] }, (await readFile(join(artifacts, 'cover.png'))).toString('base64'))
  assert.deepEqual(png, [640, 360, 0, true]); report.picture = png
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await page?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {}); console.error(JSON.stringify(report)); throw error
} finally { await browser?.close(); server?.kill('SIGTERM') }
