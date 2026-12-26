// 一句话生成整套 when something goes wrong on the way (kit.mjs is the way it goes): what was paid for is neither lost
// nor paid for again. A backdrop that fails and is drawn by itself, three new ones given up, the quiet picture, the room's things, the
// stickers or the gifts failing, another project opened meanwhile, words being typed on the stage as the set comes; and 画一张 going on with
// its card closed. Each step counts what the image service was asked for. Screenshots go to STAGE_KIT_SHOTS.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isGifts, isRoom, isSill, isStickers, isThings, openKit } from './kit-page.mjs'

const artifacts = process.env.STAGE_KIT_SHOTS || await mkdtemp(join(tmpdir(), 'stage-kit-')), report = { artifacts }
await mkdir(artifacts, { recursive: true })
let opened = {}
try {
  const { page, drawn, service, errors } = await openKit((more) => { opened = { ...opened, ...more } })
  const panel = page.locator('.widgets-panel'), kit = panel.locator('.kit-maker'), button = (name) => kit.getByRole('button', { name, exact: true }), alert = (text) => kit.getByRole('alert').getByText(text).waitFor()
  const card = () => page.locator('.rail .tool', { hasText: '素材' }).click(), scenes = () => page.evaluate(() => window.__stage.store.project().scenes.map((s) => s.name)), shown = () => page.evaluate(() => window.__stage.store.get().name)
  const urls = () => kit.locator('.kit-sets img').evaluateAll((all) => all.map((i) => i.src)), images = (n) => page.waitForFunction((n) => document.querySelectorAll('.kit-sets img').length === n, n), idle = () => button('取消').waitFor({ state: 'detached' })
  /** how many pictures were asked for while this went on */
  const asked = async (what) => { const before = drawn.length; await what(); return drawn.length - before }
  const undo = () => page.evaluate(() => window.__stage.store.undo()), sticker = isStickers, quiet = (body) => /A quiet view in the same place/.test(body.prompt)
  // nothing left standing at the bottom of the window: what comes next is new
  const quieted = () => page.locator('.toast').waitFor({ state: 'detached' })
  let release = () => {}
  const hold = () => { const wait = new Promise((done) => { release = done }); service.answer = () => wait }
  await card(); await panel.getByRole('tab', { name: '生成整套画面', exact: true }).click()

  // Enter in the line asks for nothing; one of three fails: said why, drawn again by itself
  service.answer = (_, n) => n === 2 ? 500 : null
  await kit.getByRole('textbox').fill('粉色系的小卧室'); await kit.getByRole('textbox').press('Enter'); await page.waitForTimeout(200); assert.equal(await button('取消').count(), 0)
  assert.equal(await asked(async () => { await button('先画 3 张样图').click(); await kit.getByText(/样图 \d 没画出来/).waitFor(); await images(2) }), 3)
  // that one drawn again and failing again, with another page in sight: said there, and its page has a dot
  await idle(); hold(); await kit.getByRole('button', { name: /^重画样图/ }).click(); await kit.getByText('正在画样图').waitFor(); await panel.getByRole('tab', { name: '加小件', exact: true }).click(); await quieted(); release(500)
  await page.locator('.toast').waitFor(); await kit.locator('button', { hasText: '取消' }).waitFor({ state: 'detached' }); const mark = panel.getByRole('tab', { name: '生成整套画面', exact: true }); assert.match(await mark.getAttribute('class'), /busy/); await mark.click(); await kit.getByText(/样图 \d 没画出来/).waitFor()
  await page.screenshot({ path: join(artifacts, '6-backdrop-failed.png') })
  service.answer = () => null
  assert.equal(await asked(async () => { await kit.getByRole('button', { name: /^重画样图/ }).click(); await images(3); await idle() }), 1); report.one = 'drawn again by itself'

  // three new ones: given up, planned badly, or all failing, the three there stay and can be picked
  const first = await urls()
  hold(); await button('重新画三张').click(); await kit.getByText('正在画样图：已画好 0/3').waitFor(); assert.deepEqual(await urls(), first); await button('取消').click(); release(null)
  assert.deepEqual(await urls(), first); const plan = service.plan; service.plan = () => 'no'; await button('重新画三张').click(); await alert('模型没有给出能用的整套设计'); service.plan = plan
  service.answer = () => 500; assert.equal(await asked(async () => { await button('重新画三张').click(); await kit.getByRole('alert').waitFor(); await idle() }), 3); assert.deepEqual(await urls(), first)
  // given up after the first of them came: that one is there, the others can be drawn
  const from = drawn.length; service.answer = (_, n) => n === from + 1 ? null : new Promise(() => {})
  await button('重新画三张').click(); await images(1); assert.notDeepEqual((await urls())[0], first[0]); await button('取消').click(); assert.equal(await kit.getByRole('button', { name: /^重画样图/ }).count(), 2)
  service.answer = () => null; await button('重新画三张').click(); await images(3); await idle(); report.kept = 'the old three until a new one'

  // the quiet picture fails: the room and all the sheets, paid for, are kept; the next try asks for one picture only. Meanwhile words
  // are being typed on the stage: they are in the scene once the set is there
  await page.evaluate(() => { const { store } = window.__stage; store.add({ id: 'typed', kind: 'text', text: 'before', size: 40, color: '#000000', bg: 'transparent', x: 1300, y: 60, w: 400, h: 80 }) })
  await button('样图 2').click(); await kit.getByText('还要画 6 张图').waitFor(); service.answer = (body) => quiet(body) ? 500 : null
  assert.equal(await asked(async () => { await button('用这张做整套').click(); await kit.getByRole('alert').waitFor(); await idle() }), 6); assert.deepEqual(await scenes(), ['Mine'])
  await kit.getByText('还要画 1 张图').waitFor()
  hold(); const before = drawn.length; await button('用这张做整套').click(); await page.locator('.stage .text-item').dblclick(); await page.locator('.text-item.editing').waitFor(); await page.keyboard.type('typed on'); release(null)
  await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle(); assert.equal(drawn.length - before, 1); assert.ok(quiet(drawn.at(-1)))
  assert.deepEqual(await scenes(), ['Mine', '闲聊', '游戏', '马上开播', '休息', '下播', '封面']); assert.equal(await shown(), '闲聊', 'nothing is live: it goes there')
  assert.deepEqual(await Promise.all(['粉彩', '奶油'].map((name) => panel.locator('.look', { hasText: name }).getAttribute('aria-pressed'))), ['true', 'false'], 'the look picked is the set\'s')
  assert.equal(await page.evaluate(() => window.__stage.store.project().scenes[0].items.find((i) => i.id === 'typed').text), 'typed on')
  await undo(); assert.deepEqual(await scenes(), ['Mine']); assert.equal(await page.evaluate(() => window.__stage.store.get().items.find((i) => i.id === 'typed').text), 'typed on')
  // once more from the same: nothing to pay
  await kit.getByText('都画好了，再放一次不收费').waitFor(); assert.equal(await asked(async () => { await button('用这张做整套').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle() }), 0); await undo(); report.rest = 'only what was missing'

  // the sheet comes back painted all over: the rest is put in, and the stickers alone can follow, into that chat
  await button('样图 1').click(); service.answer = (body) => sticker(body) ? 'set' : null
  assert.equal(await asked(async () => { await button('用这张做整套').click(); await alert('贴纸没画出来，其余的都放好了'); await idle() }), 6)
  await page.locator('.toast', { hasText: '贴纸没画出来，其余的放好了，现在在「闲聊」' }).waitFor()
  const pictures = () => page.evaluate(() => window.__stage.store.project().scenes[1].items.flatMap((i) => i.kind === 'image' && !i.name.startsWith('摆设') ? [[i.name, !!i.hidden]] : []))
  const gamePictures = () => page.evaluate(() => window.__stage.store.project().scenes[2].items.flatMap((i) => i.kind === 'image' ? [i.name] : []))
  // [pictures on the cover, stickers on each scene's curtain]
  const elsewhere = () => page.evaluate(() => { const set = window.__stage.store.project().scenes.slice(1); return [set.at(-1).items.filter((i) => i.kind === 'image' && !i.name.startsWith('摆设')).length, ...set.map((s) => s.wipe.stickers.length)] })
  assert.deepEqual(await elsewhere(), [1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(await pictures(), [['桌子', false]]); assert.deepEqual(await gamePictures(), ['墙', '游戏框', '字条', '桌子']); await kit.getByText('还要画 1 张图').waitFor(); await button('只补贴纸（再收 1 张图的费用）').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(artifacts, '7-stickers-failed.png') })
  await page.evaluate(() => { const { store } = window.__stage; store.switchScene(store.project().scenes[0].id) }); service.answer = () => null
  assert.equal(await asked(async () => { await button('只补贴纸（再收 1 张图的费用）').click(); await page.locator('.toast', { hasText: '贴纸放好了' }).waitFor() }), 1); assert.ok(sticker(drawn.at(-1)))
  assert.deepEqual(await pictures(), [['桌子', false], ['贴纸 1', false], ['贴纸 2', false], ['贴纸 3', true], ['贴纸 4', true], ['贴纸 5', true], ['贴纸 6', true]]); assert.deepEqual(await gamePictures(), ['墙', '游戏框', '字条', '桌子', '贴纸 1', '贴纸 2'], 'two on the game\'s frame'); assert.deepEqual(await elsewhere(), [3, 3, 3, 3, 3, 3, 3], 'on the cover and every curtain too'); await undo(); assert.deepEqual(await elsewhere(), [1, 0, 0, 0, 0, 0, 0]); assert.equal((await pictures()).length, 1); assert.equal((await gamePictures()).length, 4, 'one step'); await undo()
  // the gifts come back painted all over, or as two: their alerts have words only, and the three alone can follow, into
  // both alerts in one step; one the streamer has given a picture meanwhile is left as it is
  const arts = () => page.evaluate(() => window.__stage.store.project().scenes.slice(1, 3).map((s) => s.items.find((i) => i.type === 'alert').art?.filter(Boolean).length ?? 0))
  await kit.getByRole('textbox').fill('窗边的小卧室'); service.answer = () => null; await button('重新画三张').click(); await images(3); await idle()
  await button('样图 1').click(); service.answer = (body) => isGifts(body) ? 'set' : null
  assert.equal(await asked(async () => { await button('用这张做整套').click(); await alert('礼物图没画出来，其余的都放好了'); await idle() }), 6); assert.deepEqual(await arts(), [0, 0]); assert.equal((await pictures()).length, 7)
  await page.locator('.toast', { hasText: '礼物图没画出来，其余的放好了' }).waitFor(); await kit.getByText('还要画 1 张图').waitFor(); await button('只补礼物图（再收 1 张图的费用）').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(artifacts, '8-gifts-failed.png') })
  assert.equal(await asked(async () => { await button('只补礼物图（再收 1 张图的费用）').click(); await alert('图里没有分开的三件礼物'); await idle() }), 1); assert.deepEqual(await arts(), [0, 0])
  service.answer = () => null; assert.equal(await asked(async () => { await button('只补礼物图（再收 1 张图的费用）').click(); await page.locator('.toast', { hasText: '礼物图放好了' }).waitFor() }), 1); assert.ok(isGifts(drawn.at(-1))); assert.deepEqual(await arts(), [3, 3])
  await undo(); assert.deepEqual(await arts(), [0, 0], 'one step'); await undo(); assert.deepEqual(await scenes(), ['Mine'])
  // both failing: said together, each reason once; then one of them comes and goes in, the other can still be asked for
  await button('样图 2').click(); service.answer = (body) => sticker(body) || isGifts(body) ? 500 : null
  assert.equal(await asked(async () => { await button('用这张做整套').click(); await alert('贴纸和礼物图没画出来，其余的都放好了'); await idle() }), 6); service.answer = (body) => isGifts(body) ? 500 : null
  assert.equal(await asked(async () => { await button('只补贴纸和礼物图（再收 2 张图的费用）').click(); await alert('礼物图没画出来：'); await idle() }), 2); assert.deepEqual([(await pictures()).length, ...await arts()], [7, 0, 0])
  // no alert left to put them in: said, and nothing asked for
  await page.evaluate(() => { const { store } = window.__stage; for (const n of [1, 2]) { store.switchScene(store.project().scenes[n].id); store.remove(store.get().items.find((i) => i.type === 'alert').id) } }); service.answer = () => null
  assert.equal(await asked(async () => { await button('只补礼物图（再收 1 张图的费用）').click(); await alert('礼物图没处放') }), 0); assert.equal(await kit.getByRole('button', { name: /^只补/ }).count(), 0)
  await undo(); await undo(); await undo(); await undo(); assert.deepEqual(await scenes(), ['Mine']); report.gifts = 'by themselves'
  // that chat gone: said, and nothing asked for
  await button('样图 3').click(); service.answer = (body) => sticker(body) ? 500 : null; await button('用这张做整套').click(); await alert('贴纸没画出来'); await idle(); await undo(); assert.deepEqual(await scenes(), ['Mine'])
  assert.equal(await asked(async () => { await button('只补贴纸（再收 1 张图的费用）').click(); await alert('贴纸没处放') }), 0); assert.equal(await kit.getByRole('button', { name: /^只补/ }).count(), 0); report.stickers = 'by themselves'
  // the room's things come back painted all over, and what stands in the quiet screens doesn't come: the chat and the cover
  // have the whole backdrop meanwhile, the quiet screens their view bare; the two alone can follow, behind all there is,
  // the room empty then; one undo takes them back
  const rooms = () => page.evaluate(() => { const s = window.__stage.store.project().scenes.slice(1), things = (x) => x.items.filter((i) => i.kind === 'image' && i.name.startsWith('摆设')).length; return { things: s.map(things), same: s[0].backgroundAsset === s[5].backgroundAsset, room: s[0].backgroundAsset, first: s[0].items[0].name } })
  await kit.getByRole('textbox').fill('有大窗的小卧室'); service.answer = () => null; await button('重新画三张').click(); await images(3); await idle()
  await button('样图 1').click(); service.answer = (body) => isThings(body) ? 'set' : isSill(body) ? 500 : null
  assert.equal(await asked(async () => { await button('用这张做整套').click(); await alert('房间里的摆设和等待画面的摆设没画出来，其余的都放好了'); await idle() }), 6)
  const whole = await rooms(); assert.deepEqual(whole.things, [0, 0, 0, 0, 0, 0]); assert.ok(whole.same); service.answer = () => null
  assert.equal(await asked(async () => { await button('只补房间里的摆设和等待画面的摆设（再收 2 张图的费用）').click(); await page.locator('.toast', { hasText: '摆设放好了' }).waitFor() }), 2, 'the empty room was drawn already')
  const full = await rooms(); assert.deepEqual(full.things, [6, 0, 6, 6, 6, 3]); assert.ok(full.same && full.room !== whole.room && full.first === '摆设 1')
  await undo(); assert.deepEqual(await rooms(), whole, 'one step'); await undo(); assert.deepEqual(await scenes(), ['Mine'])
  // the empty room itself failing is the same: the things, paid for, wait for it
  await button('样图 2').click(); service.answer = (body) => isRoom(body) ? 500 : null; await button('用这张做整套').click(); await alert('房间里的摆设没画出来'); await idle(); assert.deepEqual((await rooms()).things, [0, 0, 5, 5, 5, 0])
  service.answer = () => null; assert.equal(await asked(async () => { await button('只补房间里的摆设（再收 1 张图的费用）').click(); await page.locator('.toast', { hasText: '房间里的摆设放好了' }).waitFor() }), 1); assert.ok(isRoom(drawn.at(-1))); assert.deepEqual((await rooms()).things, [6, 0, 6, 6, 6, 3])
  await undo(); await undo(); report.things = 'by themselves'
  // for what follows: a backdrop with its stickers still to come
  await button('样图 3').click(); service.answer = (body) => sticker(body) ? 500 : null; await button('用这张做整套').click(); await alert('贴纸没画出来'); await idle(); await undo()
  // given up while the sheet, paid for, is being cut: the next try cuts it again and asks for nothing
  service.answer = () => null; await kit.getByText('还要画 1 张图').waitFor()
  const cutting = drawn.length
  await page.evaluate(async () => {
    const { cancelKit } = await import('/src/kitMake.ts'), make = () => [...document.querySelectorAll('.kit-maker button')].find((b) => b.textContent === '用这张做整套')
    window.gaveUp = false
    const again = () => { const b = make(); if (b) b.click(); else setTimeout(again, 0) }
    const tick = () => { if (!document.querySelector('.kit-maker').textContent.includes('已画好 1/1')) { setTimeout(tick, 0); return } window.gaveUp = !window.__stage.store.project().scenes[1]; cancelKit(); again() }
    make().click(); tick()
  })
  await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle()
  assert.ok(await page.evaluate(() => window.gaveUp)); assert.deepEqual(drawn.slice(cutting).map(sticker), [true], 'one sheet for both tries')
  assert.equal((await pictures()).length, 7); await undo(); report.cut = 'cut again, not drawn again'

  // another project opened while it is drawn, the card closed: nothing goes into it until it is told to
  await kit.getByLabel('图片模型', { exact: true }).selectOption('gpt-image-2.6-flare'); await kit.getByText('还要画 6 张图').waitFor(); hold(); await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor(); await card(); await panel.waitFor({ state: 'detached' })
  await page.evaluate(async () => { const { emptyScene } = await import('/src/scene.ts'); window.__stage.store.replace({ ...emptyScene(), name: 'Other' }) }); release(null)
  await page.locator('.toast', { hasText: '项目换了，画好的图还留着' }).waitFor(); assert.deepEqual(await scenes(), ['Other'])
  await card(); await alert('项目换了')
  // three new backdrops, and a set made from one of them, leave it waiting; told to, it goes in, for nothing
  service.answer = () => null; assert.equal(await asked(async () => { await kit.getByRole('textbox').fill('夜里的小卧室'); await button('重新画三张').click(); await images(3); await idle() }), 3); await button('放到这个项目').waitFor()
  await button('样图 1').click(); await kit.getByText('选一张后还要画').waitFor({ state: 'detached' }); assert.equal(await asked(async () => { await button('用这张做整套').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle() }), 6)
  assert.equal(await asked(async () => { await button('放到这个项目').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 13); await idle() }), 0); assert.equal((await pictures()).length, 7); assert.equal(await button('放到这个项目').count(), 0)
  await undo(); await undo(); assert.deepEqual(await scenes(), ['Other']); report.project = 'kept through new backdrops, put in when told'
  // the model picked is still picked, so what it drew isn't paid for again
  await button('样图 1').click(); await kit.getByText('都画好了，再放一次不收费').waitFor(); assert.equal(await kit.getByLabel('图片模型', { exact: true }).inputValue(), 'gpt-image-2.6-flare')
  // all of it failing with the card closed is said too
  await button('样图 2').click(); hold(); await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor(); await card(); await panel.waitFor({ state: 'detached' }); await quieted(); release(500); await page.locator('.toast').waitFor(); assert.deepEqual(await scenes(), ['Other']); await card(); await kit.getByRole('alert').waitFor()
  // one waiting can be let go
  await button('样图 3').click(); hold(); await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor()
  await page.evaluate(async () => { const { emptyScene } = await import('/src/scene.ts'); window.__stage.store.replace({ ...emptyScene(), name: 'Third' }) }); release(null); await alert('项目换了')
  await button('不要了').click(); assert.equal(await button('放到这个项目').count(), 0); assert.equal(await kit.getByRole('alert').count(), 0); assert.deepEqual(await scenes(), ['Third'])
  // two waiting: said, and only the latest is let go; the other, made again from its backdrop, no longer waits for a second go
  const leave = async (backdrop, name) => {
    await button(backdrop).click(); hold(); await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor()
    await page.evaluate(async (name) => { const { emptyScene } = await import('/src/scene.ts'); window.__stage.store.replace({ ...emptyScene(), name }) }, name); release(null); await alert('项目换了')
  }
  service.answer = () => null; await kit.getByRole('textbox').fill('窗边的小书房'); await button('重新画三张').click(); await images(3); await idle()
  await leave('样图 1', 'Fourth'); await leave('样图 2', 'Fifth'); await kit.getByText('还有 2 套画好没放').waitFor()
  await button('不要了').click(); await kit.getByText('还有 2 套画好没放').waitFor({ state: 'detached' }); await button('放到这个项目').waitFor()
  await button('样图 1').click(); assert.equal(await asked(async () => { await button('用这张做整套').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle() }), 0); assert.equal(await button('放到这个项目').count(), 0); await undo(); assert.deepEqual(await scenes(), ['Fifth']); report.waiting = 'the latest first, and never twice'

  // 画一张: closed and opened again it is still being drawn; its scene gone, the picture waits for another
  const maker = panel.locator('.picture-maker'), draw = maker.getByRole('button', { name: '画一张', exact: true })
  await panel.getByRole('tab', { name: '画一张图', exact: true }).click(); hold(); const single = drawn.length; await maker.getByRole('textbox').fill('海边'); await draw.click(); await maker.getByText('正在画，可能要一两分钟').waitFor(); await card(); await panel.waitFor({ state: 'detached' }); await card()
  await maker.getByText('正在画，可能要一两分钟').waitFor(); assert.equal(await draw.count(), 0); await maker.getByRole('button', { name: '取消', exact: true }).waitFor()
  await page.evaluate(() => { const { store } = window.__stage, id = store.get().id; store.addScene(true); store.removeScene(id) }); release(null)
  await maker.getByRole('alert').getByText('原来的镜头不在了').waitFor(); assert.ok(!await page.evaluate(() => window.__stage.store.get().backgroundAsset))
  await maker.getByRole('button', { name: '设为当前镜头的背景', exact: true }).click(); assert.ok(await page.evaluate(() => window.__stage.store.get().backgroundAsset)); assert.equal(drawn.length - single, 1); await draw.waitFor(); report.single = 'goes on, and waits'
  // failed while another page of the card is in sight: said at the bottom of the window, and a dot on the page it is about
  hold(); await maker.getByRole('textbox').fill('山顶'); await draw.click(); await maker.getByText('正在画，可能要一两分钟').waitFor(); await panel.getByRole('tab', { name: '加小件', exact: true }).press('Home'); assert.equal(await maker.isVisible(), false)
  await quieted(); release(500); await maker.locator('[role=alert]').waitFor({ state: 'attached' }); await page.locator('.toast', { hasText: await maker.locator('[role=alert]').textContent() }).waitFor(); await maker.locator('button', { hasText: '取消' }).waitFor({ state: 'detached' }); const tab = panel.getByRole('tab', { name: '画一张图', exact: true }); assert.match(await tab.getAttribute('class'), /busy/); await tab.click(); await maker.getByRole('alert').waitFor(); assert.doesNotMatch(await tab.getAttribute('class'), /busy/); report.away = 'said, and marked'
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await opened.page?.screenshot({ path: join(artifacts, 'failed-retry.png') }).catch(() => {}); console.error(JSON.stringify(report)); throw error
} finally { await opened.close?.() }
