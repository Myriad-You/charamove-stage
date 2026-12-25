// Each goal from the start page, with a model already set up, counting the actions it takes (a click, or a line typed
// and sent with Enter): 我来演 to its output window (≤ 3), AI 来开播 to a running 直播间 (≤ 5), 和角色聊天 to a chat
// answering your first line (≤ 2), 做一段视频 to a finished video (≤ 4). Prints the counts.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const LIMITS = { perform: 3, live: 5, chat: 2, video: 4 }
const counts = {}, errors = []
let server, browser
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
  /** a fresh page on the start page, the model set up (a fixture behind it), and a click that counts */
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] })
    await context.addInitScript((base) => {
      if (sessionStorage.getItem('goals-ready')) return
      sessionStorage.setItem('goals-ready', '1')
      localStorage.setItem('livliv-stage:locale', 'zh-Hans')
      localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', provider: 'custom', base: base + '/fixture-ai', key: 'test-only', model: 'fixture-model', airi: false }))
    }, `http://127.0.0.1:${port}`)
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/fixture-ai/chat/completions') return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ text: '你好，我们开始吧。', emotion: 'happy', action: 'nod', cues: [] }) } }] } })
      if (url.pathname === '/api/me') return route.fulfill({ json: { signed_in: false } })
      if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
      return route.abort()
    })
    const page = await context.newPage(); page.setDefaultTimeout(testTimeout(30000)); page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.start-page .goal-tile')
    let clicks = 0
    const click = async (locator) => { await locator.click(); clicks++ }
    const type = async (locator, text) => { await locator.fill(text); await locator.press('Enter'); clicks++ }
    const loaded = () => page.waitForFunction(() => [...window.__stage.actors.values()].length > 0 && [...window.__stage.actors.values()].every((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
    return { context, page, click, type, clicks: () => clicks, loaded }
  }
  const goal = (page, label) => page.locator('.start-page .goal-tile', { hasText: label }).first()
  const footer = (page) => page.locator('.popover.checklist footer .primary')

  // 我来演: the goal (your character, its camera), then 输出到 OBS and its window
  {
    const { context, page, click, clicks, loaded } = await open()
    await click(goal(page, '我来演').locator('.goal-main'))
    await page.waitForSelector('.popover.checklist'); await loaded()
    await page.waitForFunction(() => [...window.__stage.actors.values()].some((a) => a.item.lines === 'me' && a.inputPhase === 'on'))
    await click(page.locator('.topbar .output-button'))
    const popup = page.waitForEvent('popup')
    await click(page.locator('.output-settings').getByRole('button', { name: '打开输出窗口', exact: true }))
    await (await popup).waitForLoadState()
    counts.perform = clicks(); await context.close()
  }
  // 我来演 over a stage that already has an AI character (和角色聊天, then the start page again from the logo): you
  // perform that character, not a partner's checklist asking for one to perform
  {
    const { context, page, click, loaded } = await open()
    await click(goal(page, '和角色聊天'))
    await page.waitForSelector('.popover.checklist'); await loaded()
    const before = await page.evaluate(() => window.__stage.store.get().items.filter((i) => i.kind === 'character').map((c) => c.id))
    await page.locator('.topbar .brand-home').click()
    await click(goal(page, '我来演').locator('.goal-main'))
    await page.waitForSelector('.popover.checklist')
    const cast = await page.evaluate(() => window.__stage.store.get().items.filter((i) => i.kind === 'character').map((c) => ({ id: c.id, lines: c.lines })))
    assert.deepEqual(cast, before.map((id) => ({ id, lines: 'me' })), 'the same character, yours to perform')
    assert.equal(await page.locator('.popover.checklist').getByText('先放一个「我来演」的角色').count(), 0)
    await context.close()
  }
  // AI 来开播: the goal, then 开播 (no chat connected: it waits for viewers)
  {
    const { context, page, click, clicks, loaded } = await open()
    await click(goal(page, 'AI 来开播').locator('.goal-main'))
    await page.waitForSelector('.popover.checklist'); await loaded()
    assert.equal((await footer(page).innerText()).trim(), '开播')
    await click(footer(page))
    await page.waitForFunction(() => { const c = window.__stage.conversation(); return c.running && c.mode === 'live' })
    assert.equal(await page.evaluate(() => window.__stage.conversation().scope), 'public', 'a 直播间 is public')
    // on air in the desktop app's smallest window: the four controls in their bar over the console's right end, clear of
    // what you type and of the stage's caption; the one under the pointer grows to the left, and one pressed in passing
    // does nothing
    await page.setViewportSize({ width: 1100, height: 700 })
    const box = (selector) => page.locator(selector).boundingBox(), controls = page.locator('.controls .control')
    // the stage is laid out again a moment after the window
    await page.waitForFunction(() => { const r = (sel) => document.querySelector(sel).getBoundingClientRect(); return r('.caption').bottom <= r('.controls').top })
    const bar = await box('.controls'), card = await box('.console-card')
    assert.equal(await controls.count(), 4); assert.ok(bar.height < 40 && bar.width > bar.height * 3 && bar.width < 180, 'a short bar of icons')
    assert.ok(bar.y + bar.height <= card.y && Math.abs(bar.x + bar.width - card.x - card.width) < 2, 'over the right end')
    const places = () => controls.evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().right)))
    const rest = await places()
    for (let i = 0; i < 4; i++) { await controls.nth(i).hover(); await page.waitForTimeout(260); assert.deepEqual((await places()).slice(i), rest.slice(i), 'its right end and what follows stay') }
    await page.evaluate(() => { const end = document.querySelector('.control.end'), at = (type, timeStamp) => { const e = new PointerEvent(type, { bubbles: true, pointerType: 'mouse' }); Object.defineProperty(e, 'timeStamp', { value: timeStamp }); return e }; end.dispatchEvent(at('pointerover', 1000)); end.dispatchEvent(at('pointerdown', 1100)); end.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
    assert.equal(await page.evaluate(() => window.__stage.conversation().running), true, 'a press in passing ends nothing')
    // the topic is written where its tag is
    await page.locator('.topic-tag').click(); await page.locator('.topic-edit').fill('周末去哪儿玩'); await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => window.__stage.store.get().topic), '周末去哪儿玩')
    await page.setViewportSize({ width: 390, height: 800 })
    assert.ok(await page.locator('.console').evaluate((e) => [...e.querySelectorAll('button, input')].every((b) => { const r = b.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth) })), 'all of it on a phone')
    await page.setViewportSize({ width: 1100, height: 700 })
    // recording now: they are talking already, so nothing asks whether to start them
    await page.locator('.topbar .rec').first().click(); await page.locator('.popover.record').getByText('录进麦克风', { exact: true }).waitFor()
    assert.equal(await page.locator('.popover.record').getByText('同时开始对话').count(), 0)
    counts.live = clicks(); await page.evaluate(() => window.__stage.talk.stop()); await context.close()
  }
  // 和角色聊天: the goal, then your first line typed in the console and sent: the chat starts with it and answers it
  {
    const { context, page, click, type, clicks, loaded } = await open()
    await click(goal(page, '和角色聊天'))
    await page.waitForSelector('.popover.checklist'); await loaded()
    assert.equal((await footer(page).innerText()).trim(), '开始聊天')
    await type(page.locator('.console input.first-line'), '你好，今天想聊什么？')
    await page.waitForFunction(() => { const c = window.__stage.conversation(); return c.running && c.mode === 'chat' && c.waitingInput && c.lines[0]?.human && c.lines[0].text === '你好，今天想聊什么？' && c.lines.some((l) => !l.human) })
    counts.chat = clicks(); await page.evaluate(() => window.__stage.talk.stop()); await context.close()
  }
  // 做一段视频: the goal, then 开录 (the recording starts the characters talking), 结束 and 停止录制: the video
  {
    const { context, page, click, clicks, loaded } = await open()
    await click(goal(page, '做一段视频'))
    await page.waitForSelector('.popover.checklist'); await loaded()
    assert.equal((await footer(page).innerText()).trim(), '开录')
    await click(footer(page))
    await page.waitForFunction(() => window.__stage.recording().phase === 'recording' && window.__stage.conversation().running && window.__stage.conversation().mode === 'conversation')
    await page.waitForFunction(() => window.__stage.conversation().lines.length > 0)
    // a take under half a second is dropped (recording.ts): a quick first line must not stop it that soon
    await page.waitForFunction(() => performance.now() - window.__stage.recording().started >= 1000)
    await click(page.locator('.topbar .rec.live'))
    // the stage makes room for the video while it is made, and only then (src/quality.ts)
    const rates = (phase, held) => page.waitForFunction(([phase, held]) => window.__stage.recording().phase === phase && window.__stage.actors.size > 0 && [...window.__stage.actors.values()].every((a) => (a.player.maxFrameRate === 16) === held), [phase, held], { timeout: testTimeout(60000) })
    await rates('making', true); await rates('done', false)
    counts.video = clicks(); await context.close()
  }
  for (const [id, limit] of Object.entries(LIMITS)) assert.ok(counts[id] <= limit, `${id}: ${counts[id]} clicks, at most ${limit}`)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ ok: true, clicks: counts, limits: LIMITS }))
} finally {
  await browser?.close(); server?.kill('SIGTERM')
}
