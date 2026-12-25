// The bar over the stage (shell/StageBar.tsx): faces and icons at rest, the names under the pointer. The stage never
// changes size and the cell under the pointer holds still through the whole move; a finger's first tap only spreads it;
// it steps aside for a drag, gives a narrow stage its own room, and stays clear of the selection's toolbar.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(tmpdir(), 'stage-bar-')), errors = [], report = { artifacts }
let server, browser, page
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const open = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options }); context.setDefaultTimeout(testTimeout(20000))
    await context.addInitScript(() => { localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans') })
    await context.route('**/*', (route) => { const url = new URL(route.request().url()); return ['127.0.0.1', 'localhost'].includes(url.hostname) || /^(blob|data):/.test(url.href) ? route.continue() : route.abort() })
    const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
    // PNGTubers: quick to draw, and imported, so their faces are cut out of what the stage draws
    await page.evaluate(async () => {
      const { emptyScene, localModels, newCharacter, store } = await import('/src/scene.ts'), scene = { ...emptyScene(), width: 1920, height: 1080, background: '#dfe9f7', items: [] }
      const draw = async (colour) => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, 200, 200); return new Promise((done) => c.toBlob(done, 'image/png')) }
      window.cast = async (n) => {
        const items = []
        for (let i = 0; i < n; i++) {
          const key = 'bar-' + i, picture = await draw(['#e0607a', '#3aa89a', '#d8962a'][i % 3]); localModels.set(key, new Map([['closed.png', picture], ['open.png', picture]]))
          items.push({ ...newCharacter(scene, ['小雨', 'Alexandrina', '阿光', 'Bo', 'Cy', 'Di'][i], { type: 'files', key, format: 'png' }, ''), id: 'c' + i, lines: i ? 'none' : 'ai', driver: 'auto', x: 100 + i * 300, y: 400, w: 280, h: 420 })
        }
        store.replace({ ...scene, items }); store.select(null)
      }
      await window.cast(3)
    })
    await page.waitForFunction(() => window.__stage.actors.size === 3 && [...window.__stage.actors.values()].every((a) => a.status === 'ready'))
    return page
  }
  const box = (sel, n = 0) => page.evaluate(([sel, n]) => { const { left, top, right, bottom, width, height } = document.querySelectorAll(sel)[n].getBoundingClientRect(); return { left, top, right, bottom, width, height } }, [sel, n])
  const icon = (sel, n = 0) => page.evaluate(([sel, n]) => { const r = document.querySelectorAll(sel)[n].querySelector('.face, svg').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, [sel, n])
  const spread = (on) => page.waitForFunction((on) => document.querySelector('.stage-bar').classList.contains('open') === on && !document.querySelector('.stage-bar').getAnimations({ subtree: true }).length, on)
  const away = async () => { await page.mouse.move(600, 860); await spread(false) }
  const item = (id) => page.evaluate((id) => { const { store } = window.__stage; return { ...store.get().items.find((i) => i.id === id), selected: store.selected() === id } }, id)
  const count = () => page.evaluate(() => window.__stage.store.get().items.length)
  page = await open()

  // at rest: no names; the faces are pictures cut out of the stage. Spread around whatever the pointer is on, in every
  // frame of the move, both ways; the stage as it was
  await page.waitForFunction(() => document.querySelectorAll('.sb-cast .pic img').length === 3)
  const stage = await box('.stage'), rest = await box('.sb-card')
  assert.ok(rest.top > stage.top && rest.bottom < stage.top + 80, 'over the stage\'s upper edge')
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sb-name')].every((name) => name.offsetHeight === 0)), true)
  // at rest a tool is about as wide as its icon, all of them alike: their names' room is not kept
  const widths = () => page.evaluate(() => [...document.querySelectorAll('.stage-bar .tool')].map((tool) => tool.offsetWidth)); report.tools = await widths()
  assert.equal(report.tools.length, 5); assert.ok(report.tools.every((w) => w === report.tools[0] && w <= 44), 'tools at rest ' + report.tools)
  // 角色 is a round + as large as the faces beside it
  assert.deepEqual(await page.evaluate(() => { const [face, add] = ['.actor-select .face', '[data-tool=add] .face > em'].map((sel) => document.querySelector(sel)), r = add.getBoundingClientRect(); return [add.offsetWidth === face.offsetWidth, r.width === r.height, getComputedStyle(add).borderRadius, !!add.querySelector('svg')] }), [true, true, '50%', true])
  report.held = {}
  for (const [sel, n] of [['.actor-select', 0], ['.actor-select', 2], ['[data-tool=add]', 0], ['[data-tool=picture]', 0]]) {
    const at = await icon(sel, n)
    await page.evaluate(([sel, n]) => { window.seen = []; const e = document.querySelectorAll(sel)[n].querySelector('.face, svg'); const look = () => { const r = e.getBoundingClientRect(); window.seen.push(r.x + r.width / 2); window.looking = requestAnimationFrame(look) }; look() }, [sel, n])
    await page.mouse.move(at.x, at.y); await spread(true)
    assert.deepEqual(await box('.stage'), stage, 'the stage keeps its size'); const wide = await box('.sb-card')
    // the names come under the faces and the icons: it grows little, and so about its middle
    assert.ok(wide.height > rest.height && wide.width < rest.width + 48 && Math.abs(wide.left + wide.right - rest.left - rest.right) <= 40, 'with the names: ' + JSON.stringify([rest, wide]))
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sb-cast .sb-name')].map((name) => name.offsetHeight > 10 && name.textContent)), ['小雨', 'Alexandrina', '阿光', '角色'])
    // one too long for its place ends in an ellipsis
    assert.deepEqual(await page.evaluate(() => { const name = document.querySelectorAll('.sb-cast .sb-name')[1], style = getComputedStyle(name); return [style.display, style.textOverflow, name.scrollWidth > name.clientWidth] }), ['block', 'ellipsis', true])
    await away(); const off = await page.evaluate((x) => { cancelAnimationFrame(window.looking); return Math.max(...window.seen.map((one) => Math.abs(one - x))) }, at.x)
    assert.ok(off <= 1.5, `${sel} ${n} moved ${off}`); report.held[sel + n] = off
  }

  // a face selects, and no more; what can be done with the character is on the toolbar over its frame on the stage
  const menu = page.locator('.sb-popup'), tool = (name) => page.locator('.mini').getByTitle(name, { exact: true }), face = (n) => page.locator('.actor-select').nth(n)
  await face(0).click(); assert.equal((await item('c0')).selected, true); assert.equal(await menu.count(), 0); assert.equal(await face(0).getAttribute('aria-pressed'), 'true'); await tool('让 小雨 接着说').waitFor()
  await page.screenshot({ path: join(artifacts, 'selected.png') }); await face(0).click(); assert.equal((await item('c0')).selected, true, 'pressed again it stays selected')
  await face(1).click(); await page.locator('.mini').waitFor(); assert.equal(await page.locator('.mini').getByTitle(/接着说/).count(), 0); await tool('静音').click(); assert.equal((await item('c1')).muted, true); await tool('取消静音').waitFor()
  // a hidden one keeps a frame, without its handles, and is brought back there; its face selects it too
  await tool('隐藏').click(); assert.equal((await item('c1')).hidden, true); assert.match(await face(1).getAttribute('aria-label'), /^Alexandrina · 已隐藏 · 静音$/)
  await face(0).click(); assert.equal(await page.locator('.sel-frame.away').count(), 0); await face(1).click(); await page.locator('.sel-frame.away').waitFor(); assert.equal(await page.locator('.handle').count(), 0)
  await page.screenshot({ path: join(artifacts, 'hidden.png') }); await tool('显示').click(); assert.equal((await item('c1')).hidden, false); await page.locator('.handle').first().waitFor(); assert.equal(await page.locator('.sel-frame.away').count(), 0)
  await face(1).click(); await page.waitForTimeout(400); { const mini = await box('.mini'); assert.ok(mini.left >= 0 && mini.right <= (await box('.panel')).left, 'the toolbar inside the stage\'s room') }

  // however large the character is, or wherever off the stage, and zoomed in with it scrolled out of sight, the toolbar can be pressed
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const [place, zoom, upright] of [[{ x: 400, y: 50, w: 1000, h: 1500 }], [{ x: 800, y: -900, w: 280, h: 420 }], [{ x: 1900, y: 400, w: 280, h: 420 }], [{ x: 1600, y: 600, w: 280, h: 420 }, true], [{ x: 400, y: 100, w: 280, h: 1500 }, true, true]]) {
    await page.evaluate((place) => { window.__stage.store.patch('c0', place); window.__stage.store.select(null) }, place)
    // upright, the bar stands above the stage, until that is zoomed in and scrolled under it
    if (upright) { await page.evaluate(() => window.__stage.store.set({ width: 1080, height: 1920 })); await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(200) }
    if (zoom) { await page.keyboard.press('Shift+Digit0'); await page.locator('.scroll-size').waitFor({ state: 'attached' }) }
    await page.evaluate(() => window.__stage.store.select('c0')); await page.waitForTimeout(100)
    if (zoom) await page.evaluate(() => { const el = document.querySelector('.stage-box'); el.scrollLeft = 0; el.scrollTop = window.__stage.store.get().height > 1500 ? 600 : 0 }).then(() => page.waitForTimeout(200))
    // in reach: nothing lies over its first and last buttons, and the bar over the stage is clear of it, once the page has settled
    const reach = () => page.evaluate(() => { const rect = (e) => e.getBoundingClientRect(), mini = rect(document.querySelector('.mini')), bar = rect(document.querySelector('.sb-card')), buttons = [...document.querySelectorAll('.mini button')]
      return { hit: [buttons[0], buttons.at(-1)].map((b) => { const r = rect(b); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b }), clear: mini.top >= bar.bottom || mini.bottom <= bar.top || mini.left >= bar.right || mini.right <= bar.left, mini, bar } })
    let at; for (let n = 0; n < 40; n++) { at = await reach(); if (at.clear && at.hit.every(Boolean)) break; await page.waitForTimeout(100) }
    assert.ok(at.clear && at.hit.every(Boolean), 'in reach: ' + JSON.stringify([place, at]))
    await page.screenshot({ path: join(artifacts, `reach${place.x}${upright ? 'up' : ''}.png`) }); if (zoom) await page.keyboard.press('Shift+Digit1')
  }
  await page.evaluate(() => { window.__stage.store.set({ width: 1920, height: 1080 }); window.__stage.store.patch('c0', { x: 100, y: 400, w: 280, h: 420 }); window.__stage.store.select(null) }); await page.setViewportSize({ width: 1440, height: 900 }); await away()

  // a face closes the card that would lie over the toolbar
  const friends = page.locator('.collab-panel'), onto = (id) => page.locator(`.card-pages [data-page=${id}]:visible`)
  await page.locator('[data-tool=add]').click(); await onto('collab').click(); await friends.waitFor(); await face(0).click(); await friends.waitFor({ state: 'hidden' })

  // 角色 stands with the cast, after the last of them; the five that add things are on the other side of the line
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sb-card button, .sb-card .sb-line')].map((e) => e.dataset.tool ?? (e.matches('.sb-line') ? '|' : 'face'))), ['face', 'face', 'face', 'add', '|', 'caption', 'text', 'widgets', 'sounds', 'picture'])
  // one button for both ways onto the stage: two pages in the same place, what is typed on one kept while on the other,
  // the arrow keys between them with the focus, and the button closes either
  assert.equal(await page.locator('.cast-friend').count(), 0); await page.locator('[data-tool=add]').click(); const own = await box('.popover.add'); await friends.waitFor({ state: 'attached' })
  // its characters stand in a grid of their own, none over another or over what is above them
  const [filter, ...picks] = await page.locator('.popover.add :is(.add-filter, .grid .pick)').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] }))
  assert.ok(picks.length > 1); picks.forEach((a, i) => { assert.ok(a[1] >= filter[3] && a[0] >= own.left && a[2] <= own.right, 'a character out of its place'); for (const b of picks.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], 'one character over another') })
  // turning the page never leaves the place empty, not for a frame
  await page.evaluate(() => { window.empty = 0; const look = () => { if (![...document.querySelectorAll('.popover')].some((card) => card.offsetWidth)) window.empty++; window.looking = requestAnimationFrame(look) }; look() })
  await onto('collab').click(); await friends.waitFor(); assert.equal(await page.evaluate(() => { cancelAnimationFrame(window.looking); return window.empty }), 0)
  const their = await box('.collab-panel'); assert.deepEqual([their.left, their.top, their.width], [own.left, own.top, own.width]); await page.locator('.popover.add').waitFor({ state: 'hidden' })
  await page.screenshot({ path: join(artifacts, 'friends.png') })
  await page.getByLabel('你的名字', { exact: true }).fill('小林'); await onto('add').click(); await page.locator('.popover.add').waitFor(); await friends.waitFor({ state: 'hidden' }); await page.getByLabel('搜索角色').fill('Kai'); assert.equal(await page.evaluate(() => document.querySelectorAll('.popover.add .pick').length), 1); await onto('collab').click(); assert.equal(await page.getByLabel('你的名字', { exact: true }).inputValue(), '小林')
  await page.waitForFunction(() => document.activeElement.matches('.collab-panel [data-page=collab]')); await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => document.activeElement.matches('.popover.add [data-page=add]')); assert.equal(await page.getByLabel('搜索角色').inputValue(), 'Kai'); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.activeElement.matches('.collab-panel [data-page=collab]'))
  // until one is picked, the character to share is the selected one, though the page was ready before
  await onto('add').click(); await page.evaluate(() => window.__stage.store.select('c1')); await onto('collab').click(); assert.equal(await friends.locator('select').first().inputValue(), 'c1')
  await page.locator('[data-tool=add]').click(); await friends.waitFor({ state: 'hidden' }); assert.equal(await page.locator('.popover.add').count(), 0)

  // a card stands under its button and inside the window
  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 760 }); await away()
    for (const [tool, card] of [['[data-tool=add]', '.popover.add'], ['[data-tool=widgets]', '.widgets-panel'], ['[data-tool=sounds]', '.sounds-panel']]) {
      await page.locator(tool).click(); await page.locator(card).waitFor(); await spread(true); const under = await box(card), button = await icon(tool), bar = await box('.sb-card')
      assert.ok(under.top >= bar.bottom && under.left >= 0 && under.right <= width && under.bottom <= 760, card + ' inside the window')
      assert.ok(under.left <= button.x && button.x <= under.right, card + ' under its button'); await page.locator(card + ' [data-close]').first().click(); await away()
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await away()

  // something dragged on the stage: the bar steps aside until it is let go, and a pressed pointer never spreads it
  const c2 = await box('.placed.character', 2)
  await page.mouse.move(c2.left + 60, c2.top + 90); await page.mouse.down(); await page.mouse.move(c2.left, 300, { steps: 4 }); await page.locator('.stage-bar.aside').waitFor()
  await page.mouse.move(700, rest.top + 25, { steps: 6 }); await page.waitForTimeout(300); assert.equal(await page.locator('.stage-bar.open').count(), 0)
  await page.mouse.up(); await page.waitForFunction(() => !document.querySelector('.stage-bar.aside')); await page.keyboard.press('Control+z'); await away()

  // the selection's toolbar stays clear of it
  await page.evaluate(() => { window.__stage.store.patch('c1', { x: 800, y: 130 }); window.__stage.store.select('c1') })
  const tools = await box('.mini'); assert.ok(tools.top >= (await box('.sb-card')).bottom, 'under the bar'); await page.evaluate(() => window.__stage.store.select(null))

  // from the keyboard: the focus spreads it, and leaving closes it
  await page.evaluate(() => document.querySelector('.topbar button:last-of-type').focus()); for (let i = 0; i < 40 && !await page.evaluate(() => !!document.activeElement.closest('.stage-bar')); i++) await page.keyboard.press('Tab')
  await spread(true)
  // the pointer passing over it and off again doesn't close it on the keyboard
  await page.mouse.move(700, rest.top + 25); await page.mouse.move(600, 860); await page.waitForTimeout(700); await spread(true)
  // the keyboard selects from a face as the pointer does
  await face(2).focus(); await page.keyboard.press('Enter'); assert.equal((await item('c2')).selected, true); assert.equal(await page.evaluate(() => document.activeElement === document.querySelectorAll('.actor-select')[2]), true)
  // and once the pointer has pressed something there, its going closes it again
  const first = await icon('.actor-select'); await page.mouse.click(first.x, first.y); await away()
  await page.evaluate(() => document.activeElement.blur()); await spread(false)

  // a picture that can't be read: said under the bar
  await page.locator('.rail input[type=file]').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await page.locator('.rail-error').waitFor(); await page.screenshot({ path: join(artifacts, 'picture-error.png') }); await page.locator('.rail-error').click()

  // six of them: three stand in the bar, the rest under 更多, each to be selected, muted and (a right click) hidden there
  await page.evaluate(() => window.cast(6)); await page.waitForFunction(() => window.__stage.actors.size === 6)
  assert.equal(await page.locator('.sb-at > .actor-select').count(), 3); await page.locator('.sb-more').click(); assert.equal(await menu.locator('.actor-row').count(), 3)
  await menu.getByRole('button', { name: 'Cy静音' }).click(); assert.equal((await item('c4')).muted, true); await menu.locator('.actor-select', { hasText: 'Bo' }).click({ button: 'right' }); assert.equal((await item('c3')).hidden, true); await menu.locator('.actor-select', { hasText: 'Di' }).click(); assert.equal((await item('c5')).selected, true)
  await page.screenshot({ path: join(artifacts, 'more.png') })
  // the list goes when its button is pressed again, when a card opens, and on Esc, which gives the focus back to its button
  await page.locator('.sb-more').click(); await menu.waitFor({ state: 'detached' }); await page.locator('.sb-more').click(); await menu.waitFor(); await page.locator('[data-tool=add]').click(); await page.locator('.popover.add').waitFor(); assert.equal(await menu.count(), 0); await page.locator('.popover.add [data-close]').click()
  await page.locator('.sb-more').focus(); await page.keyboard.press('Enter'); await menu.waitFor(); await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !!document.activeElement.closest('.sb-popup')), true)
  await page.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); assert.equal(await page.evaluate(() => document.activeElement.matches('.sb-more')), true); await page.evaluate(() => document.activeElement.blur())

  // whatever the width and the language, it stays in the window, clear of the panel, and every tool has its name
  for (const locale of ['zh-Hans', 'en', 'ja']) for (const width of [761, 850, 999, 1000, 1100, 1280]) {
    await page.evaluate(async (locale) => (await import('/src/i18n.ts')).setLocale(locale), locale); await page.setViewportSize({ width, height: 760 }); await page.mouse.move(300, 740); await spread(false)
    for (const cell of ['.sb-cell', '[data-tool=add]', '[data-tool=picture]']) {
      const at = await icon(cell); await page.mouse.move(at.x, at.y); await spread(true)
      const fit = await page.evaluate(() => { const bar = document.querySelector('.sb-card').getBoundingClientRect(); return { left: Math.round(bar.left), clear: Math.round(document.querySelector('.panel').getBoundingClientRect().left - bar.right), names: [...document.querySelectorAll('.sb-add > .sb-name, .stage-bar .tool > span:last-child')].filter((name) => name.offsetHeight > 10 && name.scrollWidth <= name.offsetWidth && name.offsetWidth <= name.parentElement.offsetWidth).length } })
      assert.ok(fit.left >= 0 && fit.clear >= 0 && fit.names === 6, locale + width + JSON.stringify(fit)); assert.ok(Math.abs((await icon(cell)).x - at.x) <= 1.5, `${cell} still under the pointer: ${locale} ${width}`)
      await page.mouse.move(300, 740); await spread(false)
    }
  }
  await page.evaluate(async () => (await import('/src/i18n.ts')).setLocale('zh-Hans')); await page.setViewportSize({ width: 1440, height: 900 })

  // an upright stage is narrower than the bar: it stands above, off the picture
  await page.evaluate(async () => { await window.cast(3); window.__stage.store.set({ width: 1080, height: 1920 }) }); await away()
  const upright = await box('.stage'), above = await box('.sb-card'); assert.ok(above.bottom <= upright.top, 'above the upright stage'); assert.ok(upright.height > 560, 'which keeps its height: ' + upright.height)
  await page.screenshot({ path: join(artifacts, 'upright.png') })

  // a narrow window has the cast as a sheet instead
  await page.setViewportSize({ width: 600, height: 800 }); await page.locator('.app.narrow').waitFor(); assert.equal(await page.locator('.stage-bar').count(), 0)
  await page.locator('.narrow-menu > button').click(); await page.locator('.narrow-menu .item', { hasText: '角色列表' }).click(); assert.equal(await page.locator('.cast .actor-row').count(), 3)
  await page.context().close()

  // straight to the friends' page from a narrow window's menu: what is filled in stays when the page is turned
  page = await open({ viewport: { width: 420, height: 800 } }); await page.getByRole('button', { name: '更多', exact: true }).click(); await page.locator('.narrow-menu .item', { hasText: '请朋友上台' }).click()
  await page.getByLabel('你的名字', { exact: true }).fill('小林'); await page.locator('.card-pages [data-page=add]:visible').click(); await page.locator('.popover.add').waitFor(); await page.waitForTimeout(300)
  await page.locator('.card-pages [data-page=collab]:visible').click(); assert.equal(await page.getByLabel('你的名字', { exact: true }).inputValue(), '小林')
  await page.context().close()

  // a pointer on its way along it moves no button: it spreads once the pointer rests (the page's clock stands still in between)
  page = await open(); const to = await icon('[data-tool=add]'), from = await icon('.rail .tool', 3); await page.clock.install(); await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000))
  for (let k = 0; k <= 8; k++) { await page.mouse.move(from.x + (to.x - from.x) * k / 8, from.y); await page.clock.runFor(60); assert.equal(await page.locator('.stage-bar.open').count(), 0, 'still on its way, step ' + k) }
  await page.clock.runFor(200); await spread(true); assert.ok(Math.abs((await icon('[data-tool=add]')).x - to.x) <= 1.5, 'where the pointer was going, it stays')
  await page.context().close()

  // a finger: the first tap spreads it, the second does what it says
  page = await open({ hasTouch: true }); const before = await count(), at = await icon('[data-tool=text]')
  await page.touchscreen.tap(at.x, at.y); await spread(true); assert.equal(await count(), before, 'the first tap adds nothing')
  await page.touchscreen.tap(at.x, at.y); await page.waitForFunction((n) => window.__stage.store.get().items.length === n + 1, before)
  await page.touchscreen.tap(700, 800); await spread(false)

  assert.deepEqual(errors, []); console.log(JSON.stringify(report, null, 2))
} catch (error) {
  await page?.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {}); console.error(artifacts, errors); throw error
} finally { await browser?.close(); server?.kill() }
