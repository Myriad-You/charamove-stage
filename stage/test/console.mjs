// The console under the stage while a session runs (npm run test:console): the bar of its four controls (对话记录, 跳过,
// 暂停, 结束) with the pointer, with an error, with a card open beside it; and on a phone, with a finger, in each language.
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { press } from './press.mjs'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(process.env.STAGE_TEST_OUT ?? tmpdir(), 'stage-console-')), errors = []
const port = await freePort(), origin = `http://127.0.0.1:${port}`
let server, browser, page
const open = async (options) => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, ...options })
  await context.addInitScript(() => {
    localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans')
    const own = { provider: 'openai', base: location.origin + '/fixture', key: 'fixture-only' }
    localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', ...own, provider: 'custom', model: 'fixture' }))
    localStorage.setItem('livliv-stage:speech', JSON.stringify({ ...own, model: 'm', voice: 'v', asr: 'a' }))
  })
  page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(origin); await page.waitForFunction(() => !!window.__stage)
  await page.locator('.start-page .goal-tile', { hasText: '和角色聊天' }).first().click()
  await page.waitForFunction(() => document.querySelector('canvas.character') && !document.querySelector('.badge'))
  await page.evaluate(async () => {
    (await import('/src/shell/ui.ts')).ui.set({ pop: null }); window.__stage.store.select(null)
    // what the controls do, counted: the session here is only its state
    window.did = []; for (const name of ['stop', 'pause', 'resume', 'next']) window.__stage.talk[name] = () => { window.did.push(name) }
  })
  assert.deepEqual(await page.locator('.console :is(.control, .mic-pick, .st-tag, .start-rows, .start-button, .quick)').evaluateAll((all) => all.filter((e) => e.offsetHeight !== 32).map((e) => e.className)), [], 'one height before a start')
  // before a start the microphone is beside its button, in the second row
  const start = await page.evaluate(() => ['.mic-pick', '.split', '.st-tag', '.first-line'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, mid: Math.round(r.top + r.height / 2) } }))
  assert.equal(start[0].mid, start[1].mid, 'one row'); assert.ok(start[1].left - start[0].right <= 8, 'side by side'); assert.ok(start[3].mid < start[0].mid - 20); if (!options) assert.equal(start[2].mid, start[0].mid)
  // all of it on the screen and nothing over anything, from a phone to a wide window, in each language
  const size = page.viewportSize()
  for (const model of [false, true]) for (const locale of ['ja', 'en', 'zh-Hans']) for (const width of options ? [390, 320] : [1440, 1100, 890, 860, 830]) {
    await page.evaluate(async (model) => { const b = await import('/src/brain.ts'); window.own ??= b.loadBrainConfig(); b.saveBrainConfig({ ...window.own, key: model ? window.own.key : '', model: model ? window.own.model : '' }) }, model)
    await page.evaluate(async (l) => (await import('/src/i18n.ts')).setLocale(l), locale); await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(200)
    const bad = await page.evaluate(() => { const all = [...document.querySelectorAll('.console :is(.st-tag, .start-rows, .quick, .go > *, .first-line)')].map((e) => [e.className, e.getBoundingClientRect()]), over = all.filter(([, r]) => r.left < 0 || r.right > innerWidth).map(([c]) => c)
      for (const [i, [c, a]] of all.entries()) for (const [d, b] of all.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over.push(c + ' / ' + d); return over })
    assert.deepEqual(bad, [], locale + width + (model ? '' : ' with no model'))
    // the lists over the two buttons are whole
    if (options) for (const list of ['.mic-pick .pick-button', '.split .pick-button']) {
      await page.locator(list).click(); const r = await box('.pick-list'); assert.ok(r.x >= 0 && r.x + r.width <= width, list + locale + width + ': ' + r.x); await page.keyboard.press('Escape')
    }
    if (locale === 'ja' || width === 390 || (!model && locale === 'en')) await page.screenshot({ path: join(artifacts, `before-${locale}-${width}${model ? '' : '-none'}.png`) })
  }
  await page.setViewportSize(size); await page.waitForTimeout(200)
  // the second row is level whoever takes part and watches, for a start that is ready or lacks something (我也上镜 with no character of yours)
  if (!options) {
    const kinds = new Set()
    for (const goal of ['live', 'video', 'chat']) for (const audience of ['me', 'live']) for (const you of ['none', 'type', 'hold', 'handsfree', 'camera']) {
      await page.evaluate((talk) => { window.__stage.store.setTalk(talk) }, { goal, audience, you }); await page.waitForTimeout(80)
      const row = await page.locator('.console :is(.st-tag, .start-rows, .quick, .go > *, .start-button)').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [e.className, r.top + r.height / 2] }))
      assert.deepEqual(row.filter(([, mid]) => Math.abs(mid - row[0][1]) > .5), [], [goal, audience, you].join(' '))
      kinds.add(await page.locator('.start-button').evaluate((e) => e.classList.contains('blocked')))
    }
    await page.screenshot({ path: join(artifacts, 'level.png') })
    assert.equal(kinds.size, 2, 'a start that is ready, and one that lacks something')
    await page.evaluate(() => window.__stage.store.setTalk({ goal: 'chat', audience: 'me', you: 'type' }))
  }
  await conv({ running: true, mode: 'chat', waitingInput: true, generations: 3, generationLimit: 100, scope: 'private', lines: Array.from({ length: 128 }, (_, i) => ({ id: 'l' + i, who: 'x', name: 'x', text: 'x', human: false })) })
  await page.locator('.controls').waitFor()
}
const conv = (change) => page.evaluate(async (change) => (await import('/src/sessions/state.ts')).set(change, false), change)
const box = (selector) => page.locator(selector).first().boundingBox()
const did = () => page.evaluate(() => window.did.splice(0))
/** the names that can be read now */
const names = (selector) => page.locator(selector).evaluateAll((all) => all.filter((e) => +getComputedStyle(e).opacity === 1 && e.getBoundingClientRect().width > 8).map((e) => e.textContent))

try {
  server = await startVite({ port }); browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  await open()
  // icons alone at rest, round; under the pointer its own name, whole: it grows to the left, still under the pointer, and
  // what is to its right stays where it is
  await page.mouse.move(400, 300); assert.deepEqual(await names('.control .quick-name > span'), [])
  const bar = await box('.controls'), right = (b) => Math.round(b.x + b.width), rights = () => page.locator('.control').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().right)))
  assert.deepEqual(await page.locator('.control').evaluateAll((all) => all.map((e) => [e.offsetWidth, e.offsetHeight])), Array(4).fill([32, 32]))
  const rest = await rights(), away = async () => { await page.mouse.move(400, 300); await page.waitForFunction((w) => document.querySelector('.controls').getBoundingClientRect().width === w, bar.width) }
  for (const [at, name] of ['记录', '跳过', '暂停', '结束'].entries()) {
    const at0 = await page.locator('.control').nth(at).boundingBox(), spot = [at0.x + at0.width / 2, at0.y + 16]; await page.mouse.move(...spot)
    await page.waitForFunction(([at, name]) => { const e = document.querySelectorAll('.control .quick-name > span')[at]; return e.textContent === name && getComputedStyle(e).opacity === '1' && e.scrollWidth <= e.clientWidth }, [at, name])
    await page.waitForTimeout(250)
    assert.equal(right(await box('.controls')), right(bar), name); assert.deepEqual((await rights()).slice(at), rest.slice(at), name + ': its right end and what follows stay')
    assert.equal(await page.evaluate(([at, x, y]) => document.querySelectorAll('.control')[at].contains(document.elementFromPoint(x, y)), [at, ...spot]), true, name + ' is still under the pointer')
    if (at < 3) await away()
  }
  await page.screenshot({ path: join(artifacts, 'hover.png') })
  // along the bar both ways without leaving it, in a language whose names differ in length: the icon the pointer goes to
  // stays under it, all the way through the change; and 继续 in place of 暂停 leaves it there too
  await page.evaluate(async () => (await import('/src/i18n.ts')).setLocale('ja')); await away()
  const under = (x, y) => page.evaluate(([x, y]) => [...document.querySelectorAll('.control')].findIndex((e) => e.contains(document.elementFromPoint(x, y))), [x, y])
  const still = () => page.evaluate(() => Promise.all(document.querySelector('.controls').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
  for (const at of [3, 2, 1, 0, 1, 2, 3, 1, 3, 0, 2]) {
    const icon = await page.locator('.control-face > svg').nth(at).boundingBox(), to = [icon.x + icon.width / 2, icon.y + icon.height / 2]; await page.mouse.move(...to)
    await page.waitForFunction((at) => document.querySelectorAll('.control')[at].matches(':hover'), at)
    for (let i = 0; i < 8; i++) { assert.equal(await under(...to), at, 'on the icon it went to'); await page.waitForTimeout(20) }
    await still(); assert.equal(await under(...to), at, 'there at the end')
    if (at === 2) for (const paused of [true, false]) { await conv({ paused }); await still(); assert.equal(await under(...to), 2, 'paused ' + paused) }
  }
  await page.evaluate(async () => (await import('/src/i18n.ts')).setLocale('zh-Hans')); await away()
  // a narrow window with a mouse: round all the same
  await page.setViewportSize({ width: 390, height: 700 }); await page.waitForTimeout(250)
  assert.deepEqual(await page.locator('.control').evaluateAll((all) => all.map((e) => [e.offsetWidth, e.offsetHeight])), Array(4).fill([32, 32]), 'narrow')
  await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(250); await away()
  // one height, and 结束 over the button that sends
  const mid = async (selector) => { const b = await box(selector); return b.x + b.width / 2 }
  await away()
  assert.equal(await mid('.control.end'), await mid('.send'))
  // the microphone and the button that sends are in the second row, at its right end; the field has the first to itself
  const row = async (selector) => { const b = await box(selector); return Math.round(b.y + b.height / 2) }, state = await row('.st-tag')
  assert.deepEqual([await row('.mic-pick'), await row('.send')], [state, state]); assert.ok(await row('.say-line input') < state - 20)
  const card = await box('.console-card'); assert.equal(right(card) - right(await box('.send')), 7); assert.equal(right(card) - right(await box('.say-line input')), 7)
  // where the row is at its tightest: a long topic, all of it out under the pointer, keeps clear of them
  await page.evaluate(() => window.__stage.store.set({ topic: '周末去哪儿玩'.repeat(8) })); await page.setViewportSize({ width: 860, height: 700 }); await page.waitForTimeout(250)
  assert.equal(await row('.send'), await row('.st-tag'), 'still in the second row')
  await page.locator('.topic-tag').hover(); await page.waitForFunction(() => document.querySelector('.topic-tag').matches(':hover') && document.querySelector('.topic-tag').offsetWidth > 60)
  await page.evaluate(() => Promise.all(document.querySelector('.topic-tag').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
  const left = await page.locator('.status-line > *').evaluateAll((all) => Math.max(...all.filter((e) => !e.classList.contains('sr-only')).map((e) => e.getBoundingClientRect().right)))
  assert.ok(left <= (await box('.mic-pick')).x, 'clear of the microphone'); await page.screenshot({ path: join(artifacts, 'topic.png') })
  await page.evaluate(() => window.__stage.store.set({ topic: '' })); await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(250)
  assert.deepEqual(await page.locator('.console :is(.control, .send, .mic-pick, .st-tag > button, .quick)').evaluateAll((all) => all.filter((e) => e.offsetHeight !== 32).map((e) => e.className)), [])
  for (const name of ['跳过这句', '暂停', '结束']) await press(page.locator('.controls').getByRole('button', { name, exact: true }))
  assert.deepEqual(await did(), ['next', 'pause', 'stop'])
  // the events' own times decide, so they are given: over the button at 1000, pressed at 1500 and 1600
  await page.evaluate(() => {
    const button = document.querySelectorAll('.control')[2], send = (event, at) => { Object.defineProperty(event, 'timeStamp', { value: at }); button.dispatchEvent(event) }
    const pointer = (type, at) => send(new PointerEvent(type, { bubbles: true, pointerType: 'mouse' }), at), click = (at) => send(new MouseEvent('click', { bubbles: true, detail: 1 }), at)
    pointer('pointerover', 1000); for (const at of [1500, 1600]) { pointer('pointerdown', at); click(at + 10) }
  })
  assert.deepEqual(await did(), ['pause'], 'a double click is one press')

  // an error stands beside the controls: they and the stage's zoom stay where they are
  await conv({ error: '模型的密钥不对，去设置里检查一下。'.repeat(6) }); await page.locator('.over .talk-err').waitFor(); await away()
  assert.deepEqual(await box('.controls'), bar); const said = await box('.talk-err'); assert.ok(said.x + said.width <= bar.x, 'beside them')
  await page.locator('.control').nth(2).hover(); await page.waitForTimeout(250); assert.deepEqual(await box('.talk-err'), said, 'its words stay as they are while a control grows')
  await page.screenshot({ path: join(artifacts, 'error.png') }); await conv({ error: '' })

  // 对话记录 opens on what was said, whatever it showed last; the lists open over it, all of them within reach
  await page.evaluate(async () => (await import('/src/shell/ui.ts')).ui.set({ log: false, logView: 'memory' }))
  await page.locator('.control').first().click(); await page.locator('.transcript').waitFor(); assert.equal(await page.evaluate(async () => (await import('/src/shell/ui.ts')).ui.get().logView), 'history')
  for (const button of ['.mic-pick .pick-button', '.st-tag .pick-button']) {
    await page.locator(button).click(); await page.locator('.pick-list').waitFor()
    assert.deepEqual(await page.locator('.pick-item').evaluateAll((all) => all.filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }).map((e) => e.textContent)), [], 'covered')
    if (button.startsWith('.mic')) await page.screenshot({ path: join(artifacts, 'list.png') })
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.pick-list').count(), 0)
    assert.equal(await page.evaluate((button) => document.activeElement === document.querySelector(button), button), true, 'the focus is back')
  }
  // the topic: Esc leaves it as it was, Enter keeps it, and both give the focus back
  for (const [key, topic] of [['Enter', '去海边'], ['Escape', '去海边']]) {
    await page.locator('.topic-tag').click(); await page.locator('.topic-edit').fill(key === 'Enter' ? topic : '别的'); await page.keyboard.press(key)
    assert.equal(await page.evaluate(() => window.__stage.store.get().topic), topic)
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('topic-tag')), true)
  }
  await page.context().close()

  // a phone: every name is there, none leaves the screen in any language, and 结束 takes two taps
  await open({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  for (const locale of ['ja', 'en', 'zh-Hant', 'zh-Hans']) {
    await page.evaluate(async (l) => (await import('/src/i18n.ts')).setLocale(l), locale)
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(250)
      assert.equal((await names('.control .quick-name > span')).length, 4, locale + width); assert.equal((await names('.scope-tag .quick-name > span')).length, 1, 'who hears it')
      const out = await page.locator('.console button, .console input, .controls').evaluateAll((all) => all.map((e) => [e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.left < 0 || r.right > innerWidth)).map(([c, r]) => [c, r.left, r.right]))
      assert.deepEqual(out, [], locale + width)
      const cut = await page.locator('.control .quick-name > span').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)); assert.deepEqual(cut, [], locale + width)
      assert.ok(Math.abs(await page.evaluate(() => { const y = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return b.top + b.height / 2 }; return y('.send') - y('.say-line input') })) < 1, 'beside the field on a phone')
      if (width !== 390) await page.screenshot({ path: join(artifacts, `phone-${locale}-${width}.png`), clip: { x: 0, y: 480, width, height: 220 } })
    }
  }
  // on a clock of its own: the second tap has three seconds, however slow the machine
  await page.clock.install(); await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000))
  const end = page.locator('.control.end'); await end.tap(); assert.deepEqual(await did(), []); assert.match(await end.getAttribute('aria-label'), /再点一次/)
  await page.screenshot({ path: join(artifacts, 'again.png') })
  const look = () => end.evaluate(async (e) => { await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {}))); const s = getComputedStyle(e); return [s.color, s.backgroundColor] })
  await page.clock.runFor(500); assert.equal((await look())[0], 'rgb(255, 255, 255)', 'white on red while it asks')
  await page.clock.runFor(2000); await end.tap(); assert.deepEqual(await did(), ['stop'])
  await end.tap(); await page.clock.runFor(3100); assert.equal(await page.locator('.control.again').count(), 0)
  await page.clock.runFor(500); assert.equal((await look())[1], 'rgba(0, 0, 0, 0)', 'red words, not on red, though the finger was there')
  await end.tap(); assert.deepEqual(await did(), [], 'two taps far apart end nothing')
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, artifacts }))
} catch (error) { await page?.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {}); console.error(artifacts, errors); throw error }
finally { await browser?.close(); server?.kill() }
