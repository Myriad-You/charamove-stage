// 直播素材, as a streamer meets them: the whole set put on the stage, a look picked, another made by a (pretend) text
// model, viewers' lines and gifts shown, a goal counted, a countdown run; the same picture in the output window and in
// a recorded video; kept in a project; undone in one step. A picture for each size of gift, picked in the panel.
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
      if (new URL(route.request().url()).pathname.startsWith('/v1/images/')) { drawn.push({ ...body, to: new URL(route.request().url()).pathname }); return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ data: [{ b64_json: PNG }] }) }) }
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
    for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame)  // drawn at the next frame, not at once
    const { store } = await import('/src/scene.ts'), kinds = store.get().items.filter((i) => i.kind === 'widget')
    const c = [...document.querySelectorAll('canvas.widget-item')][kinds.findIndex((w) => w.type === type)], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++
    return n / (d.length / 4)
  }, type)

  // the whole set in one go; again: nothing more to add
  await page.locator('.rail .tool', { hasText: '素材' }).click()
  const panel = page.locator('.widgets-panel')
  await panel.getByRole('button', { name: '常用的四样一起放上', exact: true }).click()
  assert.deepEqual((await widgets()).map((w) => w.type), ['chat', 'alert', 'goal', 'countdown'])
  assert.equal(await panel.getByRole('button', { name: /常用的/ }).count(), 0, 'all four are there: nothing more to offer')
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
  await panel.getByRole('tab', { name: '画一张图', exact: true }).click()
  await maker.getByRole('button', { name: '贴纸（透明底）', exact: true }).click(); await maker.getByRole('textbox', { name: '想画什么', exact: true }).fill('一只打瞌睡的水母')
  await maker.getByRole('button', { name: '画一张', exact: true }).click(); await page.locator('img.image-item').waitFor()
  await maker.getByRole('button', { name: '背景', exact: true }).click(); await maker.getByRole('button', { name: '画一张', exact: true }).click()
  await page.waitForFunction(() => !!window.__stage.store.get().backgroundAsset)
  assert.deepEqual(drawn.map((d) => [d.background, d.size]), [['transparent', '1024x1024'], ['opaque', '1536x864']]); assert.match(drawn[0].prompt, /^一只打瞌睡的水母\n[^]*dark blue, blue and turquoise/); assert.ok(drawn.every((d) => !d.images && d.to.endsWith('/generations')))
  assert.equal(await maker.locator('.switch').count(), 0, 'nobody on the stage to match')
  assert.deepEqual(await page.evaluate(() => { const { store } = window.__stage; store.undo(); store.undo(); const s = store.get(); return [s.backgroundAsset ?? null, s.items.some((i) => i.kind === 'image')] }), [null, false]); report.pictures = 'a sticker and a background'
  // a browser that can't keep it (full, or a private window): paid for, so it is on the stage all the same, and that is said
  await page.evaluate(() => { const put = window.__put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'assets') throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a) } })
  await maker.getByRole('button', { name: '画一张', exact: true }).click(); await maker.getByRole('alert').getByText('没能存进这台电脑').waitFor()
  assert.deepEqual([drawn.length, await page.evaluate(() => !!window.__stage.store.get().backgroundAsset)], [3, true])
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.__put; window.__stage.store.undo() }); report.unkept = 'a picture this browser can\'t keep is shown, and said'
  // with a character there: it is shown to the model where it stands, on grey; not once that is turned off
  await page.evaluate(async () => {
    const { store, newCharacter } = await import('/src/scene.ts'), { samples } = await import('/src/library.ts'), p = samples()[0]
    store.add(newCharacter(store.get(), p.name, p.model, p.persona, .5, p.card))
  })
  await page.waitForFunction(async () => [...(await import('/src/actors.ts')).actors.values()].some((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
  if (!await maker.isVisible()) await page.locator('.rail .tool', { hasText: '素材' }).click()
  await panel.getByRole('tab', { name: '画一张图', exact: true }).click()
  await maker.getByRole('textbox', { name: '想画什么', exact: true }).fill('海边'); await maker.getByRole('button', { name: '画一张', exact: true }).click(); await page.waitForFunction(() => !!window.__stage.store.get().backgroundAsset)
  const sent = drawn.at(-1); assert.ok(sent.to.endsWith('/images/edits')); assert.match(sent.prompt, /in the middle[^]*attached picture/)
  const [at, corner] = await page.evaluate(async (url) => { const i = new Image(); i.src = url; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = (x, y) => [...g.getImageData(x, y, 1, 1).data].join(); let drawn = 0; for (let y = 0; y < i.height; y += 8) if (d(i.width / 2, y) !== '128,128,128,255') drawn++; return [drawn, d(2, 2)] }, sent.images[0].image_url)
  assert.ok(at > 20, `the character is in the picture sent: ${at}`); assert.equal(corner, '128,128,128,255')
  // a friend's character, from another computer, is never sent: with only one there, nothing to match
  const friend = await page.evaluate(async () => { const { store } = await import('/src/scene.ts'), { castPicture, shownCast } = await import('/src/stagePicture.ts'), s = store.get(), theirs = { ...s, items: s.items.map((i) => i.kind === 'character' ? { ...i, remote: { peer: 'p', person: 'x' } } : i) }; return [shownCast(s).length, shownCast(theirs).length, await castPicture(theirs)] })
  assert.deepEqual(friend, [1, 0, null])
  // a sticker is cut to its subject; one with a background is said to have one
  const cut = await page.evaluate(async () => {
    const { trimmed } = await import('/src/stagePicture.ts'), make = async (solid) => { const c = new OffscreenCanvas(100, 100), g = c.getContext('2d'); if (solid) { g.fillStyle = '#fff'; g.fillRect(0, 0, 100, 100) } g.fillStyle = '#f00'; g.fillRect(20, 30, 40, 50); return new File([await c.convertToBlob()], 's.png', { type: 'image/png' }) }
    const size = async (r) => { const b = await createImageBitmap(r.file); return [b.width, b.height, r.clear] }
    return [await size(await trimmed(await make(false))), await size(await trimmed(await make(true))), await trimmed(new File(['no picture'], 'x.png')).catch((e) => e.message)]
  })
  assert.deepEqual(cut, [[40, 50, true], [100, 100, false], '这张图片读不出来'])
  // the character's picture not to be had: said, and nothing asked for
  const before = drawn.length
  await page.evaluate(async () => { const { actors } = await import('/src/actors.ts'); for (const a of actors.values()) { window.kept = a.player.onFrame; a.player.onFrame = () => {} } })
  await maker.getByRole('button', { name: '画一张', exact: true }).click(); await maker.getByRole('alert').getByText('没拿到台上角色的画面').waitFor(); assert.equal(drawn.length, before)
  await page.evaluate(async () => { const { actors } = await import('/src/actors.ts'); for (const a of actors.values()) a.player.onFrame = window.kept })
  // another of the service's models, and one by name
  await maker.getByLabel('图片模型', { exact: true }).selectOption('gpt-image-2.6-flare'); assert.equal(await maker.getByLabel('图片模型名称', { exact: true }).count(), 0)
  await maker.getByLabel('图片模型', { exact: true }).selectOption({ label: '其他' }); await maker.getByLabel('图片模型名称', { exact: true }).fill('gpt-image-9')
  await maker.locator('.switch').click(); await maker.getByRole('button', { name: '画一张', exact: true }).click(); await maker.getByRole('button', { name: '画一张', exact: true }).waitFor(); await page.waitForTimeout(300)
  assert.equal(drawn.length, 5); assert.equal(drawn.at(-1).model, 'gpt-image-9'); assert.ok(!drawn.at(-1).images && drawn.at(-1).to.endsWith('/generations')); assert.doesNotMatch(drawn.at(-1).prompt, /attached/)
  await page.evaluate(async () => { const { store } = await import('/src/scene.ts'); store.remove(store.get().items.find((i) => i.kind === 'character').id); store.set({ background: '#8fb6c9', backgroundAsset: undefined }) }); report.alike = 'the cast shown to the model'

  // the output window, then a room: a line, a cheer with words, a command left out, a blocked viewer taken off
  const popup = page.waitForEvent('popup').catch(() => null), opened = context.waitForEvent('page')
  await panel.getByRole('tab', { name: '加小件', exact: true }).click(); await panel.getByRole('button', { name: '打开输出窗口', exact: true }).click(); const output = await opened; void popup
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

  await page.evaluate(async (id) => (await import('/src/scene.ts')).store.select(id), countdown.id)
  await page.locator('.widget-timer').getByRole('button', { name: '暂停', exact: true }).click(); assert.equal((await live()).timers[countdown.key].ends, null)
  // how long: minutes and seconds taken together, so under a minute can be written; no time at all is not taken; one press for the usual
  const long = () => page.evaluate((id) => window.__stage.store.get().items.find((i) => i.id === id).secs, countdown.id), mins = page.getByLabel('几分', { exact: true }), rest = page.getByLabel('几秒', { exact: true }), was = await long()
  await mins.fill('0'); await rest.fill('30'); await rest.press('Enter'); assert.equal(await long(), 30); await rest.fill('0'); await rest.press('Enter'); assert.deepEqual([await long(), await mins.inputValue(), await rest.inputValue()], [30, '0', '30'])
  await page.getByRole('button', { name: '10 分钟', exact: true }).click(); assert.deepEqual([await long(), await mins.inputValue(), await rest.inputValue()], [600, '10', '0']); await mins.fill('2'); await rest.fill('5'); await page.locator('.widget-timer').click(); assert.equal(await long(), 125)
  // typed, and something else on the stage picked straight away: kept, and in this one
  const pick = (id) => page.evaluate((id) => window.__stage.store.select(id), id); await rest.fill('45'); await pick(goal.id); await mins.waitFor({ state: 'detached' }); assert.equal(await long(), 165); await pick(countdown.id); assert.equal(await rest.inputValue(), '45')
  // the same with another countdown picked: not written into that one; the scene cut away while typing: one running runs on
  const other = await page.evaluate(async () => { const { store, newWidget } = await import('/src/scene.ts'), w = newWidget(store.get(), 'countdown', store.get().items.find((i) => i.kind === 'widget').look); store.add({ ...w, secs: 165 }); return store.get().items.find((i) => i.key === w.key).id }), secs = () => page.evaluate((ids) => ids.map((id) => window.__stage.store.get().items.find((i) => i.id === id).secs), [countdown.id, other])
  await pick(countdown.id); await rest.fill('50'); await pick(other); await page.waitForFunction((id) => window.__stage.store.get().items.find((i) => i.id === id).secs === 170, countdown.id); assert.deepEqual(await secs(), [170, 165])
  await page.evaluate(async (key) => (await import('/src/widgetFeed.ts')).startTimer(key, 90), countdown.key); await pick(countdown.id); await rest.fill('5'); await page.evaluate(() => { const { store } = window.__stage; window.homeScene = store.get().id; store.addScene(true) }); await mins.waitFor({ state: 'detached' }); assert.ok((await live()).timers[countdown.key].ends, 'still running')
  await page.evaluate((id) => { const { store } = window.__stage, away = store.get().id; store.switchScene(window.homeScene); store.removeScene(away); store.remove(id) }, other); await pick(countdown.id); await page.locator('.widget-timer').getByRole('button', { name: '暂停', exact: true }).click()
  await page.evaluate(([id, secs]) => window.__stage.store.patch(id, { secs }), [countdown.id, was])

  // a picture for each size of gift: picked in the panel, one taken away; what is big said there; each tried
  await page.evaluate(async (id) => { const { store } = await import('/src/scene.ts'); store.patch(id, { secs: 10, look: { ...store.get().items.find((i) => i.id === id).look, deco: 'none' } }); store.select(id) }, made[1].id)
  const art = page.locator('.gift-art'), big = page.getByLabel('多少电池 / Bits 起算大礼物', { exact: true }), pics = () => page.evaluate((id) => { const w = window.__stage.store.get().items.find((i) => i.id === id); return [w.big, (w.art ?? []).map((p) => p && p.url.startsWith('blob:'))] }, made[1].id)
  assert.equal(await big.count(), 0, 'nothing for it to change yet')
  // each a colour of its own, with an empty margin that goes
  const picture = async (colour) => ({ name: 'gift.png', mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(async (colour) => { const c = new OffscreenCanvas(300, 300), g = c.getContext('2d'); g.fillStyle = colour; g.fillRect(60, 60, 180, 180); return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())] }, colour)) })
  for (const [name, colour] of [['小礼物', '#ff0000'], ['大礼物', '#00ff00'], ['上舰 / 订阅', '#0000ff']]) {
    const chooser = page.waitForEvent('filechooser'); await art.getByRole('button', { name: `给${name}加一张图`, exact: true }).click(); await (await chooser).setFiles(await picture(colour)); await art.getByRole('button', { name: `换${name}的图`, exact: true }).waitFor()
  }
  assert.deepEqual(await pics(), [1000, [true, true, true]])
  await page.waitForTimeout(900)  // changes in quick succession are one undo step
  await art.getByRole('button', { name: '去掉小礼物的图', exact: true }).click(); assert.deepEqual(await pics(), [1000, [null, true, true]]); await page.evaluate(() => window.__stage.store.undo()); assert.deepEqual(await pics(), [1000, [true, true, true]])
  await big.fill('500'); await big.press('Enter'); assert.deepEqual(await pics(), [500, [true, true, true]]); await page.screenshot({ path: join(artifacts, 'gift-panel.png') })
  /** how much of the alert's canvas is each of the three colours, once at rest: a slow machine paints late, so it is
   *  looked at until two looks agree, as long as the gift is there */
  const gifts = (target, tier) => target.evaluate(async ({ id, tier }) => {
    const { store } = await import('/src/scene.ts'), { liveNow } = await import('/src/widgetFeed.ts'), all = store.get().items.filter((i) => i.kind === 'widget'), c = [...document.querySelectorAll('canvas.widget-item')][all.findIndex((w) => w.id === id)]
    const look = () => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = [0, 0, 0]
      for (let i = 0; i < d.length; i += 4) for (const k of [0, 1, 2]) if (d[i + k] > 200 && d[i + (k + 1) % 3] < 60 && d[i + (k + 2) % 3] < 60 && d[i + 3] > 200) n[k]++
      return n.map((v) => v / (c.width * c.height))
    }
    let last = look(), n = last
    while (liveNow().alert) { await new Promise((ok) => setTimeout(ok, 300)); n = look(); if (Date.now() - liveNow().alert?.at > 1500 && n[tier] > .01 && `${n}` === `${last}`) break; last = n }
    return n
  }, { id: made[1].id, tier })
  // asked again and again from here: waitForFunction takes an async function's promise for a yes
  const shown = async (yes) => { const end = Date.now() + testTimeout(30000); while (!yes((await live()).alert)) { assert.ok(Date.now() < end, `the alert is ${JSON.stringify((await live()).alert)}`); await page.waitForTimeout(100) } }
  const quiet = () => shown((a) => !a), size = []
  const second = page.evaluate(async () => { const { record } = await import('/src/tape.ts'), r = await record(false); window.stopTape = async () => { window.gifts = await r.stop() } }); await second
  for (const [tier, name] of ['小礼物', '大礼物', '上舰 / 订阅'].entries()) {
    await quiet(); await art.getByRole('button', { name: `试一下${name}`, exact: true }).click()
    await shown((a) => a?.tier === tier)
    const [mine, theirs] = [await gifts(page, tier), await gifts(output, tier)]
    for (const [who, n] of [['editor', mine], ['output', theirs]]) assert.ok(n[tier] > .01 && n.every((v, i) => i === tier || v === 0), `${who}, ${name}: ${n}`)
    assert.ok(Math.abs(mine[tier] - theirs[tier]) < .02, 'the same in both'); size.push(theirs[tier]); await output.screenshot({ path: join(artifacts, `gift-${tier}.png`) })
  }
  assert.ok(size[1] > size[2] && size[2] > size[0] && size[1] > size[0] * 1.5, `the big one is the biggest: ${size}`)
  // given again while waiting, it is thanked once and is big
  await quiet(); await page.evaluate(async () => { const { simulateEvent } = await import('/src/danmaku.ts'); simulateEvent({ kind: 'sub' }); simulateEvent({ kind: 'cheer', bits: 300 }); simulateEvent({ kind: 'cheer', bits: 300 }) })
  await shown((a) => a?.gift === '600 电池'); assert.equal((await live()).alert.tier, 1)
  await page.evaluate(() => window.stopTape()); report.gifts = size.map((v) => +v.toFixed(3))
  // the video has them, loaded before its first frame
  const filmed = await page.evaluate(async () => {
    const { renderTake, videoCodecs } = await import('/src/render.ts'), { pictures } = await import('/src/paint.ts')
    const { images, missing } = await pictures(window.gifts.scenes.map((s) => s.scene))
    if (!(await videoCodecs(1280, 720))) return { images: images.size, missing, seen: 'no video codecs in this browser' }
    const at = window.gifts.widgets.find((w) => w.live.alert?.tier === 1).t + 2, { file, missing: left } = await renderTake(window.gifts, 'g', () => {}, new AbortController().signal), v = document.createElement('video')
    v.muted = true; v.src = URL.createObjectURL(file); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no }); v.currentTime = at; await new Promise((ok) => { v.onseeked = ok })
    const c = new OffscreenCanvas(1280, 720), g = c.getContext('2d'); g.drawImage(v, 0, 0); const d = g.getImageData(0, 0, 1280, 720).data; let green = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 180 && d[i] < 90 && d[i + 2] < 90) green++
    return { images: images.size, missing: missing + left.pictures, seen: green > 2000 ? 'drawn in the video' : `missing: ${green}` }
  })
  assert.ok(filmed.images >= 3 && filmed.missing === 0 && !filmed.seen.startsWith('missing'), JSON.stringify(filmed)); report.filmed = filmed
  // in no shape of box, look or moment does the picture leave the widget's own box
  const out = await page.evaluate(async (id) => {
    const { paintWidget } = await import('/src/widgetPaint.ts'), { LOOKS } = await import('/src/widgets.ts'), base = window.__stage.store.get().items.find((i) => i.id === id), bad = []
    for (const [pw, ph] of [[300, 300], [400, 200], [150, 400]]) {
      const pic = new OffscreenCanvas(pw, ph); { const g = pic.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, pw, ph) }
      for (const { id: name, look } of LOOKS.filter((l) => ['cream', 'pastel', 'clear'].includes(l.id))) for (const [w, h] of [[576, 216], [576, 140], [821, 250], [420, 420], [240, 200], [700, 90]]) for (const tier of [0, 1, 2]) for (const user of ['小鱼', '一位名字特别特别特别长的观众朋友']) for (const ms of [200, 300, 340, 420, 650, 800, 1000, 3000]) {
        const c = new OffscreenCanvas(w + 80, h + 80), g = c.getContext('2d', { willReadFrequently: true }); g.translate(40, 40)
        paintWidget(g, { ...base, w, h, size: 26, look: { ...look, deco: 'none' } }, { chat: [], goals: {}, timers: {}, alert: { id: '', user, gift: '1000 电池', note: '', tier, at: 1e6, until: 1e6 + 6000 } }, 1e6 + ms, 'sans-serif', undefined, () => pic)
        const d = g.getImageData(0, 0, c.width, c.height).data; let outside = 0, seen = 0
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i + 3] < 16) continue; if (d[i + 1] > 200 && d[i] < 60) seen++; if (x < 39 || y < 39 || x > w + 40 || y > h + 40) outside++ }
        if (outside || !seen) bad.push(`${name} ${pw}x${ph} in ${w}x${h}, ${tier}, ${user.length}, ${ms} ms: ${outside} outside, ${seen} seen`)
      }
    }
    return bad
  }, made[1].id)
  assert.deepEqual(out.slice(0, 8), [], `${out.length} in all`)
  // two alerts with the same pictures, one a copy, in two scenes: each picture packed once, and all there again when opened
  const packed = await page.evaluate(async (id) => {
    const { store } = window.__stage, { projectFile, openProject } = await import('/src/project.ts'), { getAsset } = await import('/src/vault.ts'), { unzipSync } = await import('/node_modules/fflate/esm/browser.js')
    const was = store.get().items.find((i) => i.id === id).art[0].asset
    store.duplicate(id); store.addScene()
    const file = await projectFile(store.project()), zip = unzipSync(new Uint8Array(await file.arrayBuffer())), manifest = JSON.parse(new TextDecoder().decode(zip['project.json']))
    const { project } = await openProject(new File([file], 'x.livstage')), alerts = project.scenes.flatMap((s) => s.items.filter((i) => i.type === 'alert')), loads = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i.width }
    const back = await Promise.all(alerts.map(async (a) => [a.big, ...await Promise.all(a.art.map(async (p) => !!(await getAsset(p.asset)) && await loads(p.url)))]))
    store.undo(); store.undo()
    return { pictures: manifest.pictures.length, back, renamed: alerts.every((a) => a.art[0].asset !== was) }
  }, made[1].id)
  assert.deepEqual(packed.pictures, 3); assert.deepEqual(packed.back, Array(4).fill([500, 180, 180, 180])); assert.ok(packed.renamed); report.packed = packed.pictures

  // the settings, the copied scene sharing its goal, and a project file that brings them back
  await page.evaluate(async (id) => (await import('/src/scene.ts')).store.select(id), goal.id)
  await page.getByLabel('现在有', { exact: true }).fill('420'); await page.getByLabel('现在有', { exact: true }).press('Enter'); assert.equal((await live()).goals[goal.key], 420)
  const copied = await page.evaluate(async () => {
    const { store } = await import('/src/scene.ts'), before = store.get().items.filter((i) => i.kind === 'widget').map((i) => i.key); store.addScene()
    const { projectFile, openProject } = await import('/src/project.ts')
    const after = store.get().items.filter((i) => i.kind === 'widget').map((i) => i.key)
    const back = await openProject(new File([await projectFile(store.project())], 'x.livstage'))
    return { before, after, back: back.project.scenes.map((s) => s.items.filter((i) => i.kind === 'widget').length) }
  })
  assert.deepEqual(copied.after, copied.before); report.project = copied.back; assert.deepEqual(copied.back, [4, 4])

  // the time, the week and the songs: each put on by itself, not with the set; written in the panel; the songs gone
  // through; the output window has them, with no samples; back from a project file
  const only = async (name) => { if (!await panel.isVisible()) await page.locator('.rail .tool', { hasText: '素材' }).click(); await panel.locator('.widget-kinds button').first().waitFor(); assert.equal(await panel.locator('.widget-kinds button.on', { hasText: /^(弹幕框|礼物提醒|目标条|倒计时)/ }).count(), 4); assert.equal(await panel.getByRole('button', { name: /常用的/ }).count(), 0); await panel.getByRole('button', { name: new RegExp(`^${name}`) }).click(); await panel.getByRole('button', { name: '关闭', exact: true }).click() }
  const type = async (label, text) => { const box = page.getByLabel(label, { exact: true }); await box.click(); await page.keyboard.insertText(text) }, one = async (type) => (await widgets()).find((w) => w.type === type)
  await only('时钟'); assert.equal((await one('clock')).look.bg, '#06263a', 'in the look of the others'); assert.ok(await ink('clock') > .1)
  await only('日程表'); const example = await ink('schedule'); await output.waitForFunction(() => document.querySelectorAll('canvas.widget-item').length === 6); await output.waitForTimeout(300); assert.ok(example > .1)
  await type('第 1 行：什么时候', '周三 20:00'); await type('第 1 行：播什么', '杂谈'); await type('第 2 行：什么时候', '周五'); await type('第 3 行：播什么', '画画')
  assert.deepEqual((await one('schedule')).slots, [{ when: '周三 20:00', what: '杂谈' }, { when: '周五', what: '' }, { when: '', what: '画画' }])
  await page.getByRole('button', { name: '删掉第 2 行', exact: true }).click(); assert.deepEqual((await one('schedule')).slots.map((s) => s.what), ['杂谈', '画画'])
  await only('歌单'); const place = (target = page) => target.evaluate(async () => (await import('/src/scene.ts')).store.get().items.find((i) => i.type === 'songs').at)
  await type('第 1 行：歌名', '夜航星'); await page.getByLabel('第 2 行：歌名', { exact: true }).evaluate((box) => { const data = new DataTransfer(); data.setData('text/plain', '小雨伞\n\n  电话亭 \r\n晚安曲'); box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })) })
  assert.deepEqual((await one('songs')).songs, ['夜航星', '小雨伞', '电话亭', '晚安曲'])
  const press = (name) => page.getByRole('button', { name, exact: true }).click(); assert.ok(await page.getByRole('button', { name: '上一首', exact: true }).isDisabled())
  await press('下一首'); await press('下一首'); assert.equal(await place(), 2); await output.waitForTimeout(300); assert.equal(await place(output), 2); await press('删掉第 1 行'); assert.equal(await place(), 1, 'the same song is on'); assert.equal(await page.locator('.widget-lines .num.on').getAttribute('aria-label'), '唱到第 2 行')
  await page.evaluate(() => window.__stage.store.undo()); assert.deepEqual([(await one('songs')).songs.length, await place()], [4, 2], 'a step back: the song and its place'); await press('删掉第 1 行')
  await press('唱到第 3 行'); await press('下一首'); assert.equal(await place(), 3); assert.ok(await page.getByRole('button', { name: '下一首', exact: true }).isDisabled(), 'all sung'); await press('上一首'); assert.equal(await place(), 2); await press('下一首')
  await page.getByLabel('第 4 行：歌名', { exact: true }).pressSequentially('abc'); assert.deepEqual([(await one('songs')).songs.at(-1), await place(), await page.locator('.widget-lines .num.on').getAttribute('aria-label')], ['abc', 3, '唱到第 4 行'], 'one more after the last: it is on'); await press('删掉第 4 行')
  await press('回到第 1 首'); assert.equal(await place(), 0); await press('下一首')
  await page.waitForTimeout(400); for (const kind of ['clock', 'schedule', 'songs']) { const [mine, theirs] = [await ink(kind), await ink(kind, output)]; assert.ok(theirs > .1 && Math.abs(mine - theirs) < .02, `${kind}: ${mine} ${theirs}`) }
  await page.screenshot({ path: join(artifacts, 'lists.png') }); await output.screenshot({ path: join(artifacts, 'lists-output.png') })
  // in a scene copied from this one it is the same list: written in one, it is in both
  const both = await page.evaluate(() => { const { store } = window.__stage, was = store.get().id; store.addScene(); store.select(store.get().items.find((i) => i.type === 'songs').id); return was })
  await type('第 4 行：歌名', '安可曲'); const lists = (await page.evaluate(() => window.__stage.store.project().scenes.flatMap((s) => s.items.filter((i) => i.type === 'songs').map((i) => i.songs.at(-1))))); assert.deepEqual(lists, ['安可曲', '安可曲']); assert.equal(await place(), 1)
  await page.evaluate((id) => { const { store } = window.__stage, copy = store.get().id; store.switchScene(id); store.removeScene(copy) }, both)
  const again = await page.evaluate(async () => { const { projectFile, openProject } = await import('/src/project.ts'), { project } = await openProject(new File([await projectFile(window.__stage.store.project())], 'x.livstage')), w = project.scenes.flatMap((s) => s.items).filter((i) => i.kind === 'widget'); return [w.find((i) => i.type === 'clock').date, w.find((i) => i.type === 'schedule').slots.length, w.find((i) => i.type === 'songs').songs] })
  assert.deepEqual(again, [true, 2, ['小雨伞', '电话亭', '晚安曲', '安可曲']]); report.lists = 'a clock, a schedule, songs'
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await page?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {}); console.error(JSON.stringify(report), errors); throw error
} finally { await browser?.close(); server?.kill('SIGTERM') }
