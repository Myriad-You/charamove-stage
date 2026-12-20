// 直播素材, as a streamer meets them: the whole set put on the stage, a look picked, another made by a (pretend) text
// model, viewers' lines and gifts shown, a goal counted, a countdown run; the same picture in the output window and in
// a recorded video; kept in a project; undone in one step.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(tmpdir(), 'stage-widgets-')), errors = [], report = { artifacts }
const ROOM = 'room-id=1001', drawn = [], PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP43+DwHwAHAAK/K9fH4gAAAABJRU5ErkJggg=='
let server, browser, page, twitch, asked = null
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => {
    if (location.origin === 'null') return  // a window before its page
    localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans')
    if (!localStorage.getItem('livliv-stage:brain')) localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', provider: 'openai', base: 'https://model.test/v1', key: 'k', model: 'm' }))
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'model.test') {
      const body = route.request().postDataJSON()
      if (new URL(route.request().url()).pathname.endsWith('/images/generations')) { drawn.push(body); return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ data: [{ b64_json: PNG }] }) }) }
      asked = body
      const content = '{"bg":"#06263a","alpha":0.9,"ink":"#e8fbff","accent":"#5ff0d8","line":"#1c6f8c","radius":20,"font":"round","shape":"box","deco":"bubbles","thanks":"深海收到 {name} 的心意","goal":"下潜计划","soon":"即将下潜","done":"开始下潜"}'
      return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ choices: [{ message: { content } }] }) })
    }
    return ['127.0.0.1', 'localhost'].includes(url.hostname) || /^(blob|data):/.test(url.href) ? route.continue() : route.abort()
  })
  await context.routeWebSocket(/irc-ws\.chat\.twitch\.tv/, (ws) => { twitch = ws; ws.onMessage((m) => { const join = /^JOIN #(\S+)/.exec(String(m)); if (join) ws.send(`:justinfan1!justinfan1@justinfan1.tmi.twitch.tv JOIN #${join[1]}`) }) })
  page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  await page.evaluate(async () => { const { store, emptyScene } = await import('/src/scene.ts'); store.replace({ ...emptyScene(), width: 1280, height: 720, background: '#8fb6c9', name: 'Widgets', items: [{ id: 't', kind: 'text', text: 'x', size: 20, color: '#8fb6c9', bg: 'transparent', x: 0, y: 0, w: 40, h: 30 }] }) })
  const widgets = () => page.evaluate(async () => (await import('/src/scene.ts')).store.get().items.filter((i) => i.kind === 'widget'))
  const live = (target = page) => target.evaluate(async () => (await import('/src/widgetFeed.ts')).liveNow())
  /** how much of a widget's canvas is drawn on, and its average colour there */
  const ink = (type, target = page) => target.evaluate(async (type) => {
    const { store } = await import('/src/scene.ts'), kinds = store.get().items.filter((i) => i.kind === 'widget')
    const c = [...document.querySelectorAll('canvas.widget-item')][kinds.findIndex((w) => w.type === type)], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++
    return n / (d.length / 4)
  }, type)

  // the whole set in one go; again: nothing more to add
  await page.locator('.rail .tool', { hasText: '素材' }).click()
  const panel = page.locator('.widgets-panel')
  await panel.getByRole('button', { name: '整套放到舞台上', exact: true }).click()
  assert.deepEqual((await widgets()).map((w) => w.type), ['chat', 'alert', 'goal', 'countdown'])
  assert.ok(await panel.getByRole('button', { name: '整套都在舞台上了', exact: true }).isDisabled())
  await panel.getByText('OBS 里还看不到：输出窗口没开').waitFor()
  assert.ok(await ink('chat') > .02 && await ink('alert') > .02, 'an empty one shows a sample while editing')

  // a look for all of them, undone in one step; then one made from a few words
  await panel.getByRole('button', { name: /夜空/ }).click()
  assert.ok((await widgets()).every((w) => w.look.bg === '#161a36'))
  await page.evaluate(async () => (await import('/src/scene.ts')).store.undo())
  assert.ok((await widgets()).every((w) => w.look.bg === '#fffaf0'))
  await panel.getByRole('textbox', { name: /描述你想要的风格/ }).fill('深海，安静'); await panel.getByRole('button', { name: '生成样式', exact: true }).click()
  await panel.getByRole('button', { name: /生成的/ }).waitFor()
  const made = await widgets()
  assert.ok(made.every((w) => w.look.bg === '#06263a' && w.look.deco === 'bubbles')); assert.equal(asked.messages[1].content, '深海，安静')
  assert.deepEqual([made[1].words, made[2].title, made[3].title, made[3].done], ['深海收到 {name} 的心意', '下潜计划', '即将下潜', '开始下潜'])
  await page.waitForTimeout(300); await page.screenshot({ path: join(artifacts, 'panel.png') }); report.look = 'picked, undone, made'

  // a sticker and a background drawn by the streamer's own service, straight on the stage, kept as any picture
  const maker = page.locator('.picture-maker')
  await maker.getByRole('button', { name: '贴图（透明底）', exact: true }).click(); await maker.getByRole('textbox', { name: '想画什么', exact: true }).fill('一只打瞌睡的水母')
  await maker.getByRole('button', { name: '画一张', exact: true }).click(); await page.locator('img.image-item').waitFor()
  await maker.getByRole('button', { name: '背景', exact: true }).click(); await maker.getByRole('button', { name: '画一张', exact: true }).click()
  await page.waitForFunction(() => !!window.__stage.store.get().backgroundAsset)
  assert.deepEqual(drawn.map((d) => [d.background, d.size]), [['transparent', '1024x1024'], ['opaque', '1536x864']]); assert.match(drawn[0].prompt, /水母[^]*#06263a/)
  assert.deepEqual(await page.evaluate(() => { const { store } = window.__stage; store.undo(); store.undo(); const s = store.get(); return [s.backgroundAsset ?? null, s.items.some((i) => i.kind === 'image')] }), [null, false]); report.pictures = 'a sticker and a background'

  // the output window, then a room: a line, a cheer with words, a command left out, a blocked viewer taken off
  const popup = page.waitForEvent('popup').catch(() => null), opened = context.waitForEvent('page')
  await panel.getByRole('button', { name: '打开输出窗口', exact: true }).click(); const output = await opened; void popup
  output.on('pageerror', (e) => errors.push('output: ' + e.message)); await output.waitForFunction(() => document.querySelectorAll('canvas.widget-item').length === 4)
  assert.equal(await ink('chat', output), 0, 'no sample goes out')
  await panel.getByRole('button', { name: '关闭', exact: true }).click()
  await page.evaluate(async () => { const { store } = await import('/src/scene.ts'); store.patchAll((i) => i.type === 'goal' ? { ...i, target: 500 } : i.type === 'alert' ? { ...i, secs: 4 } : i); (await import('/src/danmaku.ts')).connectTwitch('ronni') })
  await page.waitForFunction(async () => (await import('/src/danmaku.ts')).chatState().status === 'on')
  const say = (user, id, text, tags = '') => twitch.send(`@${tags}display-name=${user};id=${id};${ROOM} :${user.toLowerCase()}!x@x.tmi.twitch.tv PRIVMSG #ronni :${text}`)
  const recording = page.evaluate(async () => {
    const { record } = await import('/src/tape.ts'), r = await record(false); await new Promise((done) => setTimeout(done, 6000)); window.take = await r.stop(); return true
  })
  recording.catch(() => {})
  await page.waitForTimeout(400)
  say('Ana', 'm1', '晚上好呀，今天状态怎么样'); say('Bob', 'm2', '!feed'); say('Spam', 'm3', 'bad words here'); say('Ronni', 'c1', 'Cheer300 唱首歌吧', 'bits=300;')
  await page.waitForFunction(async () => (await import('/src/widgetFeed.ts')).liveNow().alert?.user === 'Ronni')
  const now = await live()
  assert.deepEqual(now.chat.map((l) => l.user), ['Ana', 'Spam', 'Ronni']); assert.equal(now.alert.gift, '300 Bits'); assert.match(now.alert.note, /唱首歌吧/)
  const [goal, countdown] = [made[2], made[3]]; assert.equal(now.goals[goal.key], 300)
  await page.evaluate(async () => (await import('/src/danmaku.ts')).blockUser('Spam')); assert.deepEqual((await live()).chat.map((l) => l.user), ['Ana', 'Ronni'])
  await page.evaluate(async (key) => (await import('/src/widgetFeed.ts')).startTimer(key, 90), countdown.key)
  await output.waitForFunction(async () => (await import('/src/widgetFeed.ts')).liveNow().chat.length === 2)
  const a = await live(), b = await live(output); assert.deepEqual([b.goals, b.timers, b.alert], [a.goals, a.timers, a.alert])
  await page.waitForTimeout(600); assert.ok(await ink('chat', output) > .02 && await ink('alert', output) > .02)
  await output.screenshot({ path: join(artifacts, 'output.png') }); await page.screenshot({ path: join(artifacts, 'editor.png') })
  // a pretend gift is thanked after it, and not counted
  await page.evaluate(async () => (await import('/src/danmaku.ts')).simulateEvent({ kind: 'cheer', bits: 100 }))
  await page.waitForFunction(async () => (await import('/src/widgetFeed.ts')).liveNow().alert?.user === '测试观众'); assert.equal((await live()).goals[goal.key], 300)
  report.room = 'lines, a thanked cheer, a goal, a countdown, the same in the output window'

  // a second of a video and the moment it was, past the waits left out
  assert.ok(await page.evaluate(async () => {
    const { offTape, onTape } = await import('/src/tape.ts'), take = { t0: 1000, cuts: [{ from: 3000, to: 8000 }, { from: 10000, to: 11000 }] }
    return [1000, 2500, 8500, 9900, 12000].every((ms) => Math.abs(offTape(take, onTape(take, ms)) - ms) < 1e-6)
  }))
  // the video: the same painting, with the bell in it
  await recording
  const video = await page.evaluate(async () => {
    const { take } = window, { paintWidget } = await import('/src/widgetPaint.ts'), { offTape } = await import('/src/tape.ts')
    return { changes: take.widgets.length, bells: take.clips.filter((c) => c.who === 'widget').length, clock: Math.abs(offTape(take, 0) + take.clock - Date.now()) < 60000, paints: typeof paintWidget }
  })
  assert.ok(video.changes > 4 && video.bells >= 1 && video.clock, JSON.stringify(video))
  report.frame = await page.evaluate(async () => {
    const { renderTake, videoCodecs } = await import('/src/render.ts')
    if (!(await videoCodecs(1280, 720))) return 'no video codecs in this browser'
    const { file } = await renderTake(window.take, 't', () => {}, new AbortController().signal), v = document.createElement('video')
    v.muted = true; v.src = URL.createObjectURL(file); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no }); v.currentTime = 3; await new Promise((ok) => { v.onseeked = ok })
    const c = new OffscreenCanvas(1280, 720), g = c.getContext('2d'); g.drawImage(v, 0, 0)
    // the goal's box, top right: its own dark blue, not the stage's
    const [r, , bl] = g.getImageData(1010, 45, 1, 1).data
    return r < 80 && bl < 140 ? 'drawn in the video' : `missing: ${r} ${bl}`
  })
  assert.ok(!report.frame.startsWith('missing'), report.frame)

  // the settings, the copied scene sharing its goal, and a project file that brings them back
  await page.evaluate(async (id) => (await import('/src/scene.ts')).store.select(id), goal.id)
  await page.getByLabel('现在有', { exact: true }).fill('420'); await page.getByLabel('现在有', { exact: true }).press('Enter'); assert.equal((await live()).goals[goal.key], 420)
  await page.evaluate(async (id) => (await import('/src/scene.ts')).store.select(id), countdown.id)
  await page.locator('.widget-timer').getByRole('button', { name: '暂停', exact: true }).click(); assert.equal((await live()).timers[countdown.key].ends, null)
  const copied = await page.evaluate(async () => {
    const { store } = await import('/src/scene.ts'), before = store.get().items.filter((i) => i.kind === 'widget').map((i) => i.key); store.addScene()
    const { projectFile, openProject } = await import('/src/project.ts')
    const after = store.get().items.filter((i) => i.kind === 'widget').map((i) => i.key)
    const back = await openProject(new File([await projectFile(store.project())], 'x.livstage'))
    return { before, after, back: back.project.scenes.map((s) => s.items.filter((i) => i.kind === 'widget').length) }
  })
  assert.deepEqual(copied.after, copied.before); report.project = copied.back; assert.deepEqual(copied.back, [4, 4])
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await page?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {}); console.error(JSON.stringify(report), errors); throw error
} finally { await browser?.close(); server?.kill('SIGTERM') }
