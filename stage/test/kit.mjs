// 一句话生成整套, as a streamer meets it, with a (pretend) text model and image service: the 粉彩 look's scalloped
// overlays on the stage, one line asked, three backdrops shown and one picked, the rest drawn after it, four scenes
// added in one undo step; the AI host label on a build that isn't the site's. Pictures the service returns are made
// here, or taken from STAGE_KIT_SAMPLES (room.png, wait.png and six stickers: books, tulips, bow, star, sleep,
// letter) to see the set as it would look. Screenshots go to STAGE_KIT_SHOTS, or a temporary folder.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = process.env.STAGE_KIT_SHOTS || await mkdtemp(join(tmpdir(), 'stage-kit-')), samples = process.env.STAGE_KIT_SAMPLES, errors = [], report = { artifacts }, drawn = []
await mkdir(artifacts, { recursive: true })
const PLAN = { place: 'a small bedroom in soft pastel colours: a window with tied curtains, the end of a bed with a plush sheep', waitView: 'the window seen close, curtains tied at the sides, a plain evening sky',
  palette: { wall: '#f3eefa', paper: '#fcfafe', line: '#8a5fab', fill1: '#fcdbef', fill2: '#d1bce9', ink: '#4a3a66', accent: '#b03c78' },
  stickers: ['a stack of books with a mug', 'two tulips with a ribbon', 'a ribbon bow', 'a star on a cord', 'a sleeping plush sheep', 'an envelope with a heart'],
  words: { start: '马上开播', startSub: '今晚唱歌，先去倒杯水吧', break: '休息一下', breakSub: '马上回来', end: '今天就到这里', endSub: '下次见', thanks: '谢谢 {name}', done: '开始啦！' } }
const file = async (name) => (await readFile(join(samples, name))).toString('base64')
let server, browser, page, output, pictures
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => {
    if (location.origin === 'null') return
    localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans')
    if (!localStorage.getItem('livliv-stage:brain')) localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', provider: 'openai', base: 'https://model.test/v1', key: 'k', model: 'm' }))
  })
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'model.test') {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: CORS })
      const body = route.request().postDataJSON()
      if (url.pathname.startsWith('/v1/images/')) {
        drawn.push({ ...body, to: url.pathname })
        const picture = body.background === 'transparent' ? pictures.sheet : body.prompt.startsWith('The attached') ? pictures.wait : pictures.set
        return route.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ data: [{ b64_json: picture }] }) })
      }
      return route.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(PLAN) } }] }) })
    }
    return ['127.0.0.1', 'localhost'].includes(url.hostname) || /^(blob|data):/.test(url.href) ? route.continue() : route.abort()
  })

  page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })

  // what the service gives back: the samples, or flat pictures made here; the sheet always laid out here, two rows of three
  pictures = await page.evaluate(async (given) => {
    const b64 = async (c) => { const b = await c.convertToBlob({ type: 'image/png' }); return new Promise((done) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(',')[1]); r.readAsDataURL(b) }) }
    const flat = (wall, floor, thing) => { const c = new OffscreenCanvas(1536, 864), g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 1536, 864); g.fillStyle = floor; g.fillRect(0, 700, 1536, 164); g.fillStyle = thing; g.fillRect(1150, 260, 300, 440); return c }
    const sheet = new OffscreenCanvas(1024, 1024), g = sheet.getContext('2d')
    for (let i = 0; i < 6; i++) {
      const cx = 170 + (i % 3) * 342, cy = 256 + Math.floor(i / 3) * 512
      if (given) { const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${given.stickers[i]}`)).blob()), k = Math.min(260 / img.width, 360 / img.height); g.drawImage(img, cx - img.width * k / 2, cy - img.height * k / 2, img.width * k, img.height * k) }
      else { g.fillStyle = ['#f7b6cf', '#ffe08a', '#d1bce9', '#f49ac1', '#ffffff', '#fcfafe'][i]; g.strokeStyle = '#8a5fab'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 110, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = 'rgb(255 255 255 / .4)'; g.fillRect(cx - 40, cy - 40, 80, 80) }
    }
    return { set: given?.set ?? await b64(flat('#f3eefa', '#d1bce9', '#fcdbef')), wait: given?.wait ?? await b64(flat('#d1bce9', '#fcfafe', '#f7b6cf')), sheet: await b64(sheet) }
  }, samples ? { set: await file('room.png'), wait: await file('wait.png'), stickers: await Promise.all(['books', 'tulips', 'bow', 'star', 'sleep', 'letter'].map((n) => file(`${n}.png`))) } : null)
  // a character the AI speaks for: the label says so on this build too
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter } = await import('/src/scene.ts'), { samples } = await import('/src/library.ts'), p = samples()[0], s = { ...emptyScene(), name: 'Mine', background: '#efe7f8' }
    store.replace({ ...s, items: [newCharacter(s, p.name, p.model, p.persona, .5, p.card)] })
  })
  await page.waitForFunction(async () => [...(await import('/src/actors.ts')).actors.values()].some((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
  await page.locator('.stage .ai-label', { hasText: 'AI 主播' }).waitFor(); report.label = 'AI 主播'

  // the 粉彩 look: every overlay scalloped, the chat in one framed box
  await page.locator('.rail .tool', { hasText: '素材' }).click()
  const panel = page.locator('.widgets-panel')
  await panel.getByRole('button', { name: '整套放到舞台上', exact: true }).click(); await panel.getByRole('button', { name: /粉彩/ }).click()
  assert.ok(await page.evaluate(() => window.__stage.store.get().items.filter((i) => i.kind === 'widget').every((w) => w.look.frame === 'scallop' && w.look.panel === '#fcdbef')))
  const opened = context.waitForEvent('page'); await panel.getByRole('button', { name: '打开输出窗口', exact: true }).click(); output = await opened
  output.on('pageerror', (e) => errors.push('output: ' + e.message)); await output.setViewportSize({ width: 1920, height: 1080 }); await output.waitForFunction(() => document.querySelectorAll('canvas.widget-item').length === 4)
  const feed = () => page.evaluate(async () => {
    const { simulate, simulateEvent } = await import('/src/danmaku.ts')
    for (const [u, t] of [['小鱼', '晚上好！'], ['阿柚', '今天唱什么歌呀'], ['路过的猫', '第一次来，好可爱'], ['团子', '羊羊抱枕哪里买的'], ['海盐', '我来啦，刚下班']]) simulate(u, t)
    simulateEvent({ kind: 'cheer', bits: 100 })
  })
  await page.evaluate(async () => { const { startTimer, setGoal } = await import('/src/widgetFeed.ts'); for (const w of window.__stage.store.get().items) { if (w.type === 'countdown') startTimer(w.key, 272); if (w.type === 'goal') setGoal(w.key, 420) } })
  await feed(); await output.waitForTimeout(1600); await output.screenshot({ path: join(artifacts, '0-scalloped-overlays.png') })

  // one line; three backdrops, each shown as it comes; the second picked
  await panel.getByRole('textbox', { name: '一句话说说这场直播', exact: true }).fill('粉色系的小卧室，有羊羊抱枕，晚上聊天')
  await panel.getByText('大约画 5 张图，用你的 OpenAI 密钥按服务商价格收费').waitFor()
  await panel.getByRole('button', { name: '生成定调画面', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.kit-sets img').length === 3)
  assert.equal(drawn.length, 3); assert.ok(drawn.every((d) => d.to.endsWith('/generations') && !d.images && d.size === '1536x864' && /left third[^]*No writing\.$/.test(d.prompt)))
  await panel.getByRole('button', { name: '定调画面 2', exact: true }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.kit-sets button')].map((b) => getComputedStyle(b).borderTopColor === 'rgb(59, 123, 240)').join() === 'false,true,false')
  await page.screenshot({ path: join(artifacts, '5-panel.png') })
  const before = await page.evaluate(() => window.__stage.store.project().scenes.map((s) => s.id))
  await panel.getByRole('button', { name: '用这张做整套', exact: true }).click()
  await page.waitForFunction((n) => window.__stage.store.project().scenes.length === n + 4, before.length)
  // the rest drawn after the backdrop, shown it; the stickers on a transparent sheet
  const rest = drawn.slice(3); assert.deepEqual(rest.map((d) => [d.to, d.background, !!d.images?.[0]?.image_url?.startsWith('data:image/png')]).sort(), [['/v1/images/edits', 'opaque', true], ['/v1/images/edits', 'transparent', true]])
  const made = await page.evaluate(() => { const p = window.__stage.store.project(), s = window.__stage.store.get(); return { names: p.scenes.slice(-4).map((x) => x.name), active: s.name, images: s.items.filter((i) => i.kind === 'image').map((i) => !!i.hidden), widgets: s.items.filter((i) => i.kind === 'widget').map((w) => [w.type, w.look.frame]) } })
  assert.deepEqual(made.names, ['闲聊', '马上开播', '休息', '下播']); assert.equal(made.active, '闲聊')
  assert.deepEqual(made.images, [false, false, false, true, true, true, true], 'the desk, two stickers out, four waiting'); assert.deepEqual(made.widgets, [['chat', 'scallop'], ['alert', 'scallop']])
  report.made = made
  // what each new scene looks like, as it goes out
  const ids = await page.evaluate(() => window.__stage.store.project().scenes.slice(-4).map((s) => s.id))
  for (const [i, id] of ids.entries()) {
    await page.evaluate((id) => window.__stage.store.switchScene(id), id)
    if (i === 0) { await output.waitForSelector('canvas.character'); await feed() }
    if (i === 1) await page.evaluate(async () => { const { startTimer } = await import('/src/widgetFeed.ts'); const c = window.__stage.store.get().items.find((w) => w.type === 'countdown'); startTimer(c.key, 272) })
    await output.waitForTimeout(1600); await output.screenshot({ path: join(artifacts, `${i + 1}-${['chat', 'start', 'break', 'end'][i]}.png`) })
  }
  // the title is still a text: the same letters and edge on the stage, in the output and in a video; kept in a project
  await page.evaluate((id) => window.__stage.store.switchScene(id), ids[1]); await output.waitForFunction(() => document.querySelectorAll('.text-item').length === 2 && document.querySelector('.text-item').textContent === '马上开播')
  const css = (target) => target.evaluate(() => [...document.querySelectorAll('.stage .text-item')].map((e) => { const s = getComputedStyle(e); return [s.fontFamily.includes('Yuanti SC'), s.fontFamily.includes('Hiragino Maru'), s.color, s.backgroundColor, s.webkitTextStrokeColor, parseFloat(s.webkitTextStrokeWidth) > 10, s.paintOrder.startsWith('stroke')] }))
  const styled = await css(output); assert.deepEqual(styled[0], [true, false, 'rgb(252, 250, 254)', 'rgba(0, 0, 0, 0)', 'rgb(138, 95, 171)', true, true]); assert.deepEqual([styled[1][0], styled[1][2], styled[1][3], styled[1][5]], [true, 'rgb(74, 58, 102)', 'rgb(252, 250, 254)', false]); assert.deepEqual(await css(page), styled)
  const kept = await page.evaluate(async () => {
    const { paintText } = await import('/src/paint.ts'), { projectFile, openProject } = await import('/src/project.ts'), { store } = window.__stage, t = store.get().items.find((i) => i.kind === 'text')
    const seen = (it) => { const g = new OffscreenCanvas(1920, 1080).getContext('2d'); paintText(g, it); const d = g.getImageData(0, 0, 1920, 1080).data, n = { edge: 0, fill: 0 }; for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { if (d[i] === 138 && d[i + 1] === 95 && d[i + 2] === 171) n.edge++; if (d[i] === 252 && d[i + 1] === 250 && d[i + 2] === 254) n.fill++ } return n }
    const back = (await openProject(new File([await projectFile(store.project())], 'x.livstage'))).project.scenes.at(-3).items.find((i) => i.kind === 'text')
    return { edged: seen(t), plain: seen({ ...t, edge: undefined }), back: [back.text, back.font, back.edge] }
  })
  assert.ok(kept.edged.edge > 2000 && kept.edged.fill > 2000 && kept.plain.edge === 0, JSON.stringify(kept)); assert.deepEqual(kept.back, ['马上开播', 'round', '#8a5fab']); report.title = kept
  // its outline taken off in the panel on the right, its words typed anew; both undone
  const title = () => page.evaluate(() => { const t = window.__stage.store.get().items.find((i) => i.kind === 'text'); return [t.text, t.edge ?? null, t.font] })
  await page.evaluate(() => { const { store } = window.__stage; store.select(store.get().items.find((i) => i.kind === 'text').id) })
  await page.getByRole('button', { name: '不描边', exact: true }).click(); await page.locator('label.field', { hasText: '内容' }).locator('textarea').fill('快开始了')
  assert.deepEqual(await title(), ['快开始了', null, 'round'])
  await page.evaluate(() => { window.__stage.store.undo(); window.__stage.store.undo() }); assert.deepEqual(await title(), ['马上开播', '#8a5fab', 'round'])
  // one undo: all four gone, the scene before back
  await page.evaluate(() => window.__stage.store.undo())
  assert.deepEqual(await page.evaluate(() => window.__stage.store.project().scenes.map((s) => s.id)), before)
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await page?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {}); console.error(JSON.stringify(report), errors); throw error
} finally { await browser?.close(); server?.kill('SIGTERM') }
