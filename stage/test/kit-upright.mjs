// 一句话生成整套 on an upright stage (kit.mjs is the way it goes on a wide one): the backdrops and the quiet picture asked
// for upright, six scenes laid out for it, one undo; a set drawn for one way of the stage is kept, not put in, while the
// stage stands the other way, and goes in for nothing once it is turned back. Screenshots go to STAGE_KIT_SHOTS.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openKit } from './kit-page.mjs'

const artifacts = process.env.STAGE_KIT_SHOTS || await mkdtemp(join(tmpdir(), 'stage-kit-upright-')), report = { artifacts }
await mkdir(artifacts, { recursive: true })
let opened = {}
try {
  const { page, context, drawn, service, errors } = await openKit((more) => { opened = { ...opened, ...more } })
  const kit = page.locator('.widgets-panel .kit-maker'), button = (name) => kit.getByRole('button', { name, exact: true }), alert = (text) => kit.getByRole('alert').getByText(text)
  const shape = (name) => page.getByRole('button', { name, exact: true }).click(), scenes = () => page.evaluate(() => window.__stage.store.project().scenes.map((s) => [s.name, s.width, s.height].join(' ')))
  const images = (n) => page.waitForFunction((n) => document.querySelectorAll('.kit-sets img').length === n, n), idle = () => button('取消').waitFor({ state: 'detached' }), sizes = (from) => drawn.slice(from).map((d) => d.size).sort()
  const undo = () => page.evaluate(() => window.__stage.store.undo())
  let release = () => {}
  const hold = () => { const wait = new Promise((done) => { release = done }); service.answer = () => wait }

  // upright: three upright backdrops, shown upright
  await shape('9:16'); await page.locator('.rail .tool', { hasText: '素材' }).click(); await page.locator('.widgets-panel').getByRole('tab', { name: '生成整套画面', exact: true }).click()
  await kit.getByRole('textbox').fill('粉色系的小卧室，晚上边打游戏边聊'); await button('先画 3 张样图').click(); await images(3); await idle()
  assert.deepEqual(sizes(0), ['864x1536', '864x1536', '864x1536']); assert.ok(drawn.every((d) => /tall 9:16[^]*top third/.test(d.prompt)))
  assert.ok(await kit.locator('.kit-sets button').evaluateAll((all) => all.every((b) => { const r = b.getBoundingClientRect(); return Math.abs(r.height / r.width - 16 / 9) < .06 })), 'the small pictures are upright')
  await button('样图 2').click(); await page.screenshot({ path: join(artifacts, 'upright-panel.png') })

  // the stage turned: they can't be used, and it says why; turned back, they can
  await shape('16:9'); await kit.getByText('这几张是竖的').waitFor(); assert.ok(await button('用这张做整套').isDisabled()); assert.ok(!await button('重新画三张').isDisabled())
  await shape('9:16'); await kit.getByText('这几张是竖的').waitFor({ state: 'detached' })

  // turned while the rest is drawn: kept, and put in for nothing once it stands upright again
  hold(); await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor(); await shape('16:9'); release(null)
  await alert('舞台现在不是竖屏').waitFor(); assert.deepEqual(await scenes(), ['Mine 1920 1080']); assert.ok(await button('放到这个项目').isDisabled())
  assert.deepEqual(sizes(3), ['1024x1024', '1024x1024', '1536x1024', '1536x1024', '864x1536', '864x1536']); await page.screenshot({ path: join(artifacts, 'upright-kept.png') })
  await shape('9:16'); await alert('舞台现在不是竖屏').waitFor({ state: 'detached' }); await button('放到这个项目').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle()
  assert.equal(drawn.length, 9, 'nothing more to pay'); assert.deepEqual(await scenes(), ['Mine', '闲聊', '游戏', '马上开播', '休息', '下播', '封面'].map((n) => `${n} 1080 1920`)); assert.equal(await button('放到这个项目').count(), 0); report.kept = 'put in when the stage is turned back'

  // the game: its wall the stage's size, the frame by itself with nothing where the game goes, the day's line on its bar
  const game = await page.evaluate(async () => {
    const { gameBox } = await import('/src/kitPictures.ts'), s = window.__stage.store.project().scenes[2], [wall, frame] = s.items, b = gameBox(1080, 1920), read = async (it) => { const im = new Image(); im.src = it.url; await im.decode(); const g = new OffscreenCanvas(im.width, im.height).getContext('2d'); g.drawImage(im, 0, 0); return { im, alpha: (x, y) => g.getImageData(Math.round(x - it.x), Math.round(y - it.y), 1, 1).data[3] } }
    const w = await read(wall), f = await read(frame)
    return { background: s.background, size: [w.im.width, w.im.height, w.alpha(540, 60)], hole: [[.5, .5], [.02, .5], [.98, .5], [.5, .02], [.5, .98]].map(([x, y]) => f.alpha(b.x + b.w * x, b.y + b.h * y)), around: f.alpha(b.x - 12, b.y + 300), text: s.items.find((i) => i.kind === 'text').text }
  })
  assert.deepEqual(game, { background: '#00b140', size: [1080, 1920, 255], hole: [0, 0, 0, 0, 0], around: 255, text: '今天打到第三关就睡觉' }); report.game = game
  // kept in a project file as it is on the stage
  assert.ok(await page.evaluate(async () => {
    const { projectFile, openProject } = await import('/src/project.ts'), now = window.__stage.store.project(), back = (await openProject(new File([await projectFile(now)], 'x.livstage'))).project
    const plain = (p) => JSON.stringify(p.scenes.map((s) => [s.name, s.width, s.height, !!s.backgroundAsset, s.wipe?.stickers.length, s.items.map((i) => [i.kind, i.x, i.y, i.w, i.h, !!i.hidden, !!i.locked, i.size, i.text, i.kind === 'image' ? i.name : ''])]))
    return plain(now) === plain(back)
  }), 'the same after a project file')
  // as it goes out
  const popup = context.waitForEvent('page'); await page.evaluate(async () => (await import('/src/link.ts')).openOutput(1080, 1920, true)); const output = await popup
  output.on('pageerror', (e) => errors.push('output: ' + e.message)); await output.setViewportSize({ width: 1080, height: 1920 }); await output.waitForSelector('.stage')
  for (const [i, name] of ['chat', 'game', 'start', 'break', 'end', 'cover'].entries()) {
    await page.evaluate((i) => { const { store } = window.__stage; store.switchScene(store.project().scenes[i + 1].id) }, i)
    if (i < 2) { await output.waitForSelector('canvas.character'); await page.evaluate(async () => { const { simulate, simulateEvent } = await import('/src/danmaku.ts'); for (const [u, t] of [['小鱼', '晚上好！'], ['阿柚', '这关我卡了三天'], ['海盐', '刚下班，打到哪了']]) simulate(u, t); simulateEvent({ kind: 'cheer', bits: 100 }) }) }
    else await output.waitForFunction(() => document.querySelectorAll('.text-item').length === 2)
    // the stage and the output put every part in the same place
    const at = (target) => target.evaluate(() => { const s = document.querySelector('.stage').getBoundingClientRect(); return [...document.querySelectorAll('.stage canvas.widget-item, .stage .text-item, .stage canvas.character')].map((e) => { const r = e.getBoundingClientRect(); return [r.x - s.x, r.y - s.y, r.width, r.height].map((n) => n / s.width) }) })
    await output.waitForTimeout(1200)
    // each part has come in: one still growing isn't where it will be
    for (const target of [page, output]) await target.waitForFunction(() => document.querySelector('.stage').getAnimations({ subtree: true }).every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity))
    const [here, there] = [await at(page), await at(output)]
    assert.ok(here.length && here.length === there.length && here.flat().every((n, k) => Math.abs(n - there.flat()[k]) < .01), `${name}: ${JSON.stringify([here, there])}`)
    await output.screenshot({ path: join(artifacts, `upright-${i + 1}-${name}.png`) })
  }
  await output.close(); await undo(); assert.deepEqual(await scenes(), ['Mine 1080 1920'], 'one step'); report.undo = 'all six'

  // and the other way: wide ones kept from an upright stage
  service.answer = () => null; await shape('16:9'); let from = drawn.length; await button('重新画三张').click(); await images(3); await idle(); assert.deepEqual(sizes(from), ['1536x864', '1536x864', '1536x864'])
  await button('样图 1').click(); hold(); from = drawn.length; await button('用这张做整套').click(); await kit.getByText('正在画其余的画面').waitFor(); await shape('9:16'); release(null)
  await alert('舞台现在是竖屏').waitFor(); assert.deepEqual(await scenes(), ['Mine 1080 1920']); assert.deepEqual(sizes(from), ['1024x1024', '1024x1024', '1536x1024', '1536x1024', '1536x864', '1536x864'])
  await shape('16:9'); await button('放到这个项目').click(); await page.waitForFunction(() => window.__stage.store.project().scenes.length === 7); await idle(); assert.equal(drawn.length - from, 6); assert.ok((await scenes()).every((s) => s.endsWith('1920 1080'))); report.wide = 'kept too'
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await opened.page?.screenshot({ path: join(artifacts, 'failed-upright.png') }).catch(() => {}); console.error(JSON.stringify(report)); throw error
} finally { await opened.close?.() }
