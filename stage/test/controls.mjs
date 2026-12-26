// One set of controls (styles.css, at its head): in every card an input and a select are 32 high, a button 32 or, a small
// one, 28, an icon 30 or 24, all in type 13; a part that opens has its chevron at the right. And the top bar's menus close
// on a press elsewhere, with the keyboard back at the button of one it was in.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const errors = []
let server, browser
try {
  const port = await freePort(); server = await startVite({ port }); browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } }); context.setDefaultTimeout(testTimeout(20000))
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans') })
  await context.route('**/*', (route) => { const url = new URL(route.request().url()); return ['127.0.0.1', 'localhost'].includes(url.hostname) || /^(blob|data):/.test(url.href) ? route.continue() : route.abort() })
  const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const { emptyScene, newCharacter, store } = await import('/src/scene.ts'), scene = { ...emptyScene(), items: [] }
    store.replace({ ...scene, items: [{ ...newCharacter(scene, '小雨', { type: 'files', key: 'none', format: 'png' }, ''), id: 'c0', lines: 'me', driver: 'face' }] })
  })
  // a line of 对话记录, with 记住 beside its icons
  await page.evaluate(async () => { (await import('/src/sessions/state.ts')).set({ sessionId: 'one', lines: [{ id: 'l1', who: 'c0', name: '小雨', text: '今天的歌单里有三首新歌，先唱哪一首由你们来投票。', emotion: 'neutral', action: 'none', to: null, human: false }] }) })
  const set = (more) => page.evaluate(async (more) => { (await import('/src/shell/ui.ts')).ui.set(more) }, more)
  const select = (id) => page.evaluate((id) => window.__stage.store.select(id), id)
  // what of a card isn't one of the set. Tiles, a menu's lines and the bar over the stage are not controls of this kind
  const odd = (card) => page.locator(card).first().evaluate((card) => {
    for (const part of card.querySelectorAll('details')) part.open = true
    const found = [], seen = { n: 0 }, is = (e, want, name) => { const h = Math.round(e.getBoundingClientRect().height * 10) / 10; if (!want.includes(h)) found.push(`${name} "${(e.textContent || e.placeholder || e.title).trim().slice(0, 14)}" ${h}`) }
    for (const e of card.querySelectorAll('button, input, select, summary')) {
      if (!e.offsetWidth || e.matches('[type=range], [type=file], [type=checkbox], [type=radio], [type=color], .swatch, .pick, .look, .link, .name, .shot-choice, .shot-start, .item, .account-tab, .fold, :is(.widget-kinds, .kit-sets, .demo-launch, .zoom) *')) continue
      seen.n++
      const style = getComputedStyle(e), type = parseFloat(style.fontSize)
      if (e.matches('summary')) { if (getComputedStyle(e, '::after').width !== '7px' || style.listStyleType !== 'none') found.push('summary ' + e.textContent); if (type !== 13) found.push('type ' + type + ' ' + e.textContent); continue }
      if (type !== 13 && !e.matches('.icon')) found.push(`type ${type} "${(e.textContent || e.placeholder).trim().slice(0, 14)}"`)
      if (e.matches('.search input')) is(e.parentElement, [32], 'search')
      else if (e.matches('input, select')) is(e, [32], e.tagName)
      else if (e.matches('.icon')) is(e, [30, 24], 'icon')
      // two lines of a long name are fine; one line is one of two heights
      else if (e.getBoundingClientRect().height < 45) is(e, [32, 28], 'button')
    }
    return [seen.n > 0, found]
  })
  for (const [name, card, state] of [
    ['角色', '.popover.add', { pop: 'add' }], ['请朋友上台', '.collab-panel', { pop: 'collab' }], ['直播素材', '.widgets-panel, .popover:has(.widget-kinds)', { pop: 'widgets' }],
    ['调音台', '.mixer-panel', { pop: 'mixer' }], ['直播间', '.live-settings, .desktop-live-settings', { pop: 'live' }], ['实时通话', '.realtime-settings', { pop: 'realtime' }],
    ['录制', '.popover.record', { pop: 'record' }], ['输出到 OBS', '.output-settings', { pop: 'output' }], ['准备清单', '.popover.checklist', { pop: 'checklist' }], ['开始选项', '.popover.start-options', { pop: 'start-options' }],
    ['设置 · 通用', '.popover.settings', { pop: 'settings', settingsTab: 'general' }], ['设置 · 连接', '.popover.settings', { pop: 'settings', settingsTab: 'ai', settingsModel: 'realtime' }], ['设置 · 帐号', '.popover.settings', { pop: 'settings', settingsTab: 'account' }],
    ['对话记录', '.transcript', { pop: null, log: true, logView: 'history' }], ['记忆', '.transcript', { pop: null, log: true, logView: 'memory' }],
  ]) {
    await set({ pop: null, log: false }); await set(state); await page.locator(card).first().waitFor(); if (name === '对话记录') await page.locator('.transcript .acts .link').waitFor(); await page.waitForTimeout(150)
    assert.deepEqual(await odd(card), [true, []], name)
  }
  await set({ pop: null, log: false })
  assert.deepEqual(await odd('.panel'), [true, []], '舞台设置')
  await select('c0'); await page.locator('.panel .card-pages').waitFor()
  for (const tab of await page.locator('.panel .card-pages [role=tab]').all()) { await tab.click(); await page.waitForTimeout(150); assert.deepEqual(await odd('.panel'), [true, []], await tab.innerText()) }
  // the title is as high over the stage's settings as over a character's
  const head = () => page.locator('.panel-head').evaluate((e) => e.offsetHeight), own = await head(); await select(null); assert.equal(await head(), own)

  // Space on the name of a part that opens is that part's, not the stage's start
  await set({ pop: 'start-options' }); const part = page.locator('.popover.start-options details').first(); await part.locator('summary').focus()
  const was = await part.evaluate((e) => e.open); await page.keyboard.press('Space'); await page.waitForFunction((was) => document.querySelector('.popover.start-options details')?.open === !was, was)
  await page.keyboard.press('Escape'); await page.locator('.popover').waitFor({ state: 'detached' })

  for (const [button, menu] of [['.templates-button', '.templates-button + .dropdown'], ['.scene-switcher > button', '.shots-menu'], ['.more-button', '.more-menu .dropdown']]) {
    await page.locator('.topbar ' + button).click(); await page.locator(menu).waitFor()
    await page.mouse.click(620, 28); await page.locator(menu).waitFor({ state: 'detached' })
    await page.locator('.topbar ' + button).focus(); await page.keyboard.press('Enter'); await page.locator(menu).waitFor(); await page.keyboard.press('Tab')
    assert.ok(await page.evaluate((menu) => document.querySelector(menu).contains(document.activeElement), menu), menu)
    await page.keyboard.press('Escape'); await page.locator(menu).waitFor({ state: 'detached' })
    assert.ok(await page.evaluate((button) => document.activeElement === document.querySelector('.topbar ' + button), button), 'back at ' + button)
  }
  // the panel folds away and comes back by the top bar's last button, which says whose settings they are
  const fold = page.locator('.topbar .right > button').last(); assert.equal(await fold.getAttribute('title'), '收起舞台设置')
  await fold.click(); await page.locator('.panel').waitFor({ state: 'detached' }); await select('c0'); await page.locator('.topbar [title="展开角色设置"]').click(); await page.locator('.panel').waitFor(); await select(null)
  // 对话记录 is whole at any width
  await set({ log: true, logView: 'history' })
  for (const width of [900, 700, 610, 390]) { await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(200); assert.ok(await page.locator('.transcript').evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }), '对话记录 ' + width) }
  await set({ log: false })
  // on the smallest phones nothing of the top bar lies on what is beside it
  for (const [width, recording] of [[390], [360], [320], [320, true], [360, true], [400, true]]) {
    if (recording && !await page.locator('.topbar .rec.live').count()) { await page.evaluate(() => void window.__stage.rec.start({ mic: false, talk: false })); await page.locator('.topbar .rec.live').waitFor() }
    await page.setViewportSize({ width, height: 800 }); await page.locator('.app.narrow').waitFor(); await page.waitForTimeout(300)
    const spans = await page.evaluate(() => [...document.querySelectorAll('.topbar :is(button, input)')].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right] }).sort((a, b) => a[0] - b[0]))
    assert.ok(spans.every(([left, right], i) => right <= width && (!i || left >= spans[i - 1][1] - .5)), width + (recording ? ' recording ' : ' ') + JSON.stringify(spans))
  }
  assert.deepEqual(errors, []); console.log('controls ok')
} catch (error) { console.error(error, errors); process.exitCode = 1 } finally { await browser?.close(); server?.kill() }
