// A Charamove figure through the whole app (src/bodies/figure.ts; the fixture is drawn by a script, test/fixtures/README.md):
// its zip imported from the add card, a refused one leaving the stage as it was, the player loaded with the first figure
// and not before, expressions and blinks on the canvas, kept over a reload, saved in a project and opened elsewhere, in
// the output window, in a recording, and a lost WebGL context said on the character.
// STAGE_FIGURE=<folder> runs it on another package; STAGE_FIGURE_SHOTS=<folder> keeps its pictures.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unzipSync, zipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const dir = process.env.STAGE_FIGURE ?? fileURLToPath(new URL('fixtures/figure', import.meta.url)), shots = process.env.STAGE_FIGURE_SHOTS
const files = { 'manifest.json': await readFile(join(dir, 'manifest.json')), 'atlas.png': await readFile(join(dir, 'atlas.png')) }
const zip = (name, at = 'Mira/figure/') => ({ name, mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [at + k, v])), { level: 0 })) })
const errors = [], report = {}
let server, browser
try {
  const port = await freePort(), origin = `http://127.0.0.1:${port}`; server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = async () => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
    await c.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
    await c.route('**/*', (route) => { const url = new URL(route.request().url()); return url.hostname === '127.0.0.1' && !url.pathname.startsWith('/api/') || ['blob:', 'data:'].includes(url.protocol) ? route.continue() : route.abort() })
    return c
  }
  const open = async (c, path = '/') => { const p = await c.newPage(); p.setDefaultTimeout(testTimeout(30000)); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(origin + path, { waitUntil: 'networkidle' }); return p }
  const figureReady = (p) => p.waitForFunction(() => { const a = [...window.__stage.actors.values()].find((x) => x.format === 'figure'); if (a?.status !== 'ready') return false
    // and it is drawn: the middle of its canvas isn't clear (the output window draws the poses the editor sends)
    const { canvas } = a.player, d = canvas.width > 8 && canvas.getContext('2d').getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data
    return !!d && d[3] > 200 }, null, { timeout: testTimeout(120000) })  // two windows drawing without a GPU are slow
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: join(shots, name + '.png') }) }
  const first = await context(); let loaded = false
  first.on('request', (r) => { if (/figureStage/.test(r.url())) loaded = true })
  const page = await open(first)
  await page.evaluate(async () => { const { store, emptyScene } = await import('/src/scene.ts'); window.__stage.talk.detach(); store.replace(emptyScene()) })
  assert.equal(loaded, false, 'a stage without a figure doesn\'t load its player')

  // a zip from the add card (and made small, for a machine that draws WebGL without a GPU); one that is no figure is refused there and nothing is placed
  const add = async (file) => { if (!await page.locator('.card.add').isVisible()) await page.getByRole('button', { name: /^(添加角色|角色|放一个角色)/ }).first().click(); await page.locator('.card.add input[type=file][accept*=zip]').setInputFiles(file) }
  await add({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'manifest.json': Buffer.from('{"name":"an app"}'), 'atlas.png': files['atlas.png'] })) })
  await page.getByText('形象包读不出来：请重新导出').waitFor()
  assert.equal(await page.evaluate(() => window.__stage.store.get().items.length), 0)
  await add(zip('Mira.zip')); await figureReady(page)
  assert.equal(loaded, true)
  const item = await page.evaluate(() => { const c = window.__stage.store.get().items[0]; const s = window.__stage.store.get(), h = s.height / 3; window.__stage.store.patch(c.id, { lines: 'none', muted: true, x: s.width / 4, y: s.height / 3, w: h * 0.75, h }); return { id: c.id, name: c.name, format: c.model.format, expressions: window.__stage.actors.get(c.id).player.model.expressions.map((e) => e.id) } })
  assert.equal(item.name, 'Mira'); assert.equal(item.format, 'figure')
  for (const id of ['smile', 'shy', 'angry', 'sad', 'surprised', 'confused']) assert.ok(item.expressions.includes(id), id)
  report.item = item; await shot(page, '1-imported')

  // what is on the canvas: the figure, its mouth and lids going with the pose, its places for props
  const drawn = await page.evaluate(async () => {
    const { makePlayer } = await import('/src/bodies/index.ts'), { sourceOf } = await import('/src/bodies/index.ts'), model = window.__stage.store.get().items[0].model
    const canvas = document.createElement('canvas'), player = makePlayer(canvas, 'figure', { autoplay: false }), W = 240, H = 320
    await player.load(await sourceOf(model))
    const params = { angleX: 0, angleY: 0, angleZ: 0, eyeLOpen: 1, eyeROpen: 1, eyeBallX: 0, eyeBallY: 0, browLY: 0, browRY: 0, mouthOpen: 0, vowel: 0, smile: 0, bodyX: 0, bodyZ: 0, breath: 0 }
    const draw = (p = {}, frames = 45) => { for (let i = 0; i < frames; i++) player.renderPose({ params: { ...params, ...p }, move: { x: 0, y: 0, s: 1 }, expr: {} }, 1 / 30, [W, H]); return canvas.getContext('2d').getImageData(0, 0, W, H).data }
    const differs = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++; return n }
    player.renderPose({ params, move: { x: 0, y: 0, s: 1 }, expr: {} }, 1 / 30, [8, 8])  // a recording settles a character this small
    const rest = draw(), open = draw({ mouthOpen: 1 })
    draw(); const blink = draw({ eyeLOpen: 0, eyeROpen: 0 }, 2)
    draw(); const at = (n) => player.getAnchor(n), head = at('head'); draw({ angleX: 30 }); const right = at('head'); draw({ angleZ: 30 }); const tilted = at('head')
    let filled = 0; for (let i = 3; i < rest.length; i += 4) if (rest[i] > 200) filled++
    draw(); const crown = at('crown'), body = at('body')
    player.dispose({ release: true })
    return { filled: filled / (W * H), corner: rest[3], mouth: differs(rest, open), blink: differs(rest, blink), head, right, tilted, crown, body }
  })
  assert.ok(drawn.filled > 0.2 && drawn.corner === 0, `a figure on a clear canvas: ${drawn.filled}`)
  assert.ok(drawn.mouth > 10, 'the mouth opens'); assert.ok(drawn.blink > 20, 'a blink of two frames shuts the eyes')
  assert.ok(drawn.right.x > drawn.head.x, 'the head turns to the picture\'s right'); assert.ok(drawn.tilted.rotation > 0.1, 'and tilts clockwise')
  assert.ok(drawn.crown.y < drawn.head.y && drawn.head.y < drawn.body.y)
  report.drawn = { filled: drawn.filled, mouth: drawn.mouth, blink: drawn.blink }

  // the output window has it, kept there from the same import
  const output = await open(first, '/?output=1'); await figureReady(output); await shot(output, '2-output'); await output.close()

  // a recording draws it again on a canvas of its own; its picture, part-way in, has the figure's colours
  report.take = await page.evaluate(async () => {
    const { recording } = await import('/src/recording.ts'), until = (phases) => new Promise((resolve) => { const t = setInterval(() => { if (phases.includes(recording().phase)) { clearInterval(t); resolve() } }, 50) })
    await window.__stage.rec.start({ mic: false, talk: false }); await until(['recording', 'error'])
    await new Promise((resolve) => setTimeout(resolve, 2000)); await window.__stage.rec.stop(); await until(['done', 'error', 'idle'])
    const r = recording(); if (r.phase !== 'done') return { phase: r.phase, error: r.error }
    const video = document.createElement('video'); video.muted = true; video.src = URL.createObjectURL(r.made.file)
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error('the video does not play')) })
    await new Promise((resolve) => { video.onseeked = resolve; video.currentTime = Math.min(1, video.duration / 2) })
    const c = window.__stage.store.get().items[0], s = window.__stage.store.get(), canvas = document.createElement('canvas'), w = canvas.width = 320, h = canvas.height = Math.round(320 * video.videoHeight / video.videoWidth), g = canvas.getContext('2d', { willReadFrequently: true })
    g.drawImage(video, 0, 0, w, h)
    const x = Math.max(0, c.x) / s.width * w, y = Math.max(0, c.y) / s.height * h, box = g.getImageData(x, y, Math.max(1, c.w / s.width * w), Math.max(1, c.h / s.height * h)).data, seen = new Set()
    for (let i = 0; i < box.length; i += 4) seen.add([box[i] >> 5, box[i + 1] >> 5, box[i + 2] >> 5].join())
    return { phase: r.phase, seconds: r.made.seconds, colours: seen.size, picture: canvas.toDataURL('image/png') }
  })
  if (shots && report.take.picture) await writeFile(join(shots, '3-recorded.png'), Buffer.from(report.take.picture.split(',')[1], 'base64'))
  delete report.take.picture
  assert.equal(report.take.phase, 'done', JSON.stringify(report.take)); assert.ok(report.take.colours > 12, `the figure is in the video: ${report.take.colours} colours`)

  // still there after a reload; saved in a project, and opened in a browser that has never seen it
  const download = page.waitForEvent('download'); await page.locator('.topbar .more-button').click(); await page.getByRole('button', { name: '保存项目', exact: true }).click()
  const project = await readFile(await (await download).path())
  await page.waitForTimeout(500); await page.reload({ waitUntil: 'networkidle' }); await figureReady(page)
  const elsewhere = await open(await context())
  await elsewhere.locator('.topbar input[type=file]').setInputFiles({ name: 'mira.livstage', mimeType: 'application/zip', buffer: project })
  await figureReady(elsewhere); report.opened = await elsewhere.evaluate(() => [...window.__stage.actors.values()].map((a) => a.format))
  assert.deepEqual(report.opened, ['figure']); await elsewhere.close()

  // chosen by the Charamove button as its two files, as they are in an exported folder; one alone is said to be short of the other
  const picked = await open(await context()), choose = async (names) => {
    if (!await picked.locator('.card.add').isVisible()) await picked.getByRole('button', { name: /^(添加角色|角色|放一个角色)/ }).first().click()
    const asked = picked.waitForEvent('filechooser'); await picked.locator('.imports').getByRole('button', { name: 'Charamove', exact: true }).click(); const chooser = await asked
    assert.ok(chooser.isMultiple()); await chooser.setFiles(names.map((name) => ({ name, mimeType: name.endsWith('png') ? 'image/png' : 'application/json', buffer: files[name] })))
  }
  await picked.evaluate(async () => { const { store, emptyScene } = await import('/src/scene.ts'); window.__stage.talk.detach(); store.replace(emptyScene()) })
  await choose(['manifest.json']); await picked.getByText('形象包缺少文件：要有 manifest.json 和 atlas.png').waitFor()
  // two zips at once: said what to choose, of either kind
  await picked.locator('.card.add input[type=file][accept*=zip]').setInputFiles(['a.zip', 'b.zip'].map((name) => ({ name, mimeType: 'application/zip', buffer: Buffer.from('zip') })))
  await picked.getByText('没找到角色：选 LivLiv 模型包').waitFor()
  await choose(['manifest.json', 'atlas.png']); await figureReady(picked)
  // the A/B flag charamove-logo: off, the button is its name in text; ?flag=charamove-logo shows the logo, and is kept
  // until ?flag=-charamove-logo; the button's name is the same either way
  const logo = async (query) => {
    await picked.goto(new URL(`/${query}`, picked.url()).href, { waitUntil: 'load' }); await picked.waitForFunction(() => window.__stage)
    if (!await picked.locator('.card.add').isVisible()) await picked.locator('[data-tool=add]').click()
    const button = picked.locator('.imports').getByRole('button', { name: 'Charamove', exact: true }); await button.waitFor(); return button.locator('img').count()
  }
  assert.deepEqual([await logo(''), await logo('?flag=charamove-logo'), await logo(''), await logo('?flag=-charamove-logo'), await logo('')], [0, 1, 1, 0, 0])
  await picked.close()

  // one a later player wrote, in a project: the character says a newer Stage is needed, not to export it again
  const held = unzipSync(project), at = Object.keys(held).filter((name) => { try { return !!JSON.parse(Buffer.from(held[name]).toString()).anime25dPlayback } catch { return false } })
  assert.equal(at.length, 1, `the project holds the figure's manifest: ${Object.keys(held)}`)
  const later = JSON.parse(Buffer.from(held[at[0]]).toString()); later.anime25dPlayback.version = 99
  const older = await open(await context())
  await older.locator('.topbar input[type=file]').setInputFiles({ name: 'later.livstage', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ ...held, [at[0]]: Buffer.from(JSON.stringify(later)) })) })
  await older.waitForFunction(() => [...window.__stage.actors.values()].some((a) => a.status === 'error'))
  await older.getByText('这个模型需要更新版本的 Stage').first().waitFor(); await shot(older, '4-later'); await older.close()

  // the figure's own context, on a canvas nobody sees, is lost: the character says so and the page goes on
  const lost = await page.evaluate(async () => {
    const a = [...window.__stage.actors.values()][0]
    a.player.body.context().getExtension('WEBGL_lose_context').loseContext()
    const until = performance.now() + 5000
    while (a.status !== 'error' && performance.now() < until) await new Promise((resolve) => setTimeout(resolve, 50))
    return { status: a.status, error: a.error }
  })
  assert.deepEqual(lost, { status: 'error', error: '图形设备已重置，请重新加载角色' })
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ ok: true, ...report }))
} finally {
  await browser?.close(); server?.kill('SIGTERM')
}
