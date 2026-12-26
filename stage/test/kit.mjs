// 一句话生成整套, as a streamer meets it, with a (pretend) text model and image service: the 粉彩 look's scalloped
// overlays on the stage, one line asked, three backdrops shown and one picked, the rest drawn after it, six scenes
// added in one undo step, the game one see-through where the game goes; the AI host label on a build that isn't the site's. Pictures the service returns are made
// in kit-page.mjs, or taken from STAGE_KIT_SAMPLES (room.png, wait.png and six stickers: books, tulips, bow, star, sleep,
// letter) to see the set as it would look. Screenshots go to STAGE_KIT_SHOTS, or a temporary folder.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isGifts, isRoom, isSill, isStickers, isThings, openKit } from './kit-page.mjs'
import { testTimeout } from './vite.mjs'

const artifacts = process.env.STAGE_KIT_SHOTS || await mkdtemp(join(tmpdir(), 'stage-kit-')), report = { artifacts }
await mkdir(artifacts, { recursive: true })
let opened = {}, output
try {
  const { page, context, drawn, errors } = await openKit((more) => { opened = { ...opened, ...more } })
  await page.locator('.stage .ai-label', { hasText: 'AI 主播' }).waitFor(); report.label = 'AI 主播'

  // the 粉彩 look: every overlay scalloped, the chat in one framed box
  await page.locator('.rail .tool', { hasText: '素材' }).click()
  const panel = page.locator('.widgets-panel')
  await panel.getByRole('button', { name: '常用的四样一起放上', exact: true }).click(); await panel.getByRole('button', { name: /粉彩/ }).click()
  assert.ok(await page.evaluate(() => window.__stage.store.get().items.filter((i) => i.kind === 'widget').every((w) => w.look.frame === 'scallop' && w.look.panel === '#fcecf7')))
  const popup = context.waitForEvent('page'); await panel.getByRole('button', { name: '打开输出窗口', exact: true }).click(); output = await popup
  output.on('pageerror', (e) => errors.push('output: ' + e.message)); await output.setViewportSize({ width: 1920, height: 1080 }); await output.waitForFunction(() => document.querySelectorAll('canvas.widget-item').length === 4)
  const feed = () => page.evaluate(async () => {
    const { simulate, simulateEvent } = await import('/src/danmaku.ts')
    for (const [u, t] of [['小鱼', '晚上好！'], ['阿柚', '今天唱什么歌呀'], ['路过的猫', '第一次来，好可爱'], ['团子', '羊羊抱枕哪里买的'], ['海盐', '我来啦，刚下班']]) simulate(u, t)
    simulateEvent({ kind: 'cheer', bits: 100 })
  })
  await page.evaluate(async () => { const { startTimer, setGoal } = await import('/src/widgetFeed.ts'); for (const w of window.__stage.store.get().items) { if (w.type === 'countdown') startTimer(w.key, 272); if (w.type === 'goal') setGoal(w.key, 420) } })
  await feed(); await output.waitForTimeout(1600); await output.screenshot({ path: join(artifacts, '0-scalloped-overlays.png') })

  // one line; three backdrops, each shown as it comes; the second picked
  await panel.getByRole('tab', { name: '生成整套画面', exact: true }).click()
  await panel.getByRole('textbox', { name: '一句话说说这场直播', exact: true }).fill('粉色系的小卧室，有羊羊抱枕，晚上聊天')
  await panel.getByText('先画 3 张，挑好后再画约 6 张；用你的 OpenAI 密钥，按服务商价格收费').waitFor()
  await panel.getByRole('button', { name: '先画 3 张样图', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.kit-sets img').length === 3)
  assert.equal(drawn.length, 3); assert.ok(drawn.every((d) => d.to.endsWith('/generations') && !d.images && d.size === '1536x864' && /left third[^]*No writing\.$/.test(d.prompt)))
  await panel.getByRole('button', { name: '样图 2', exact: true }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.kit-sets button')].map((b) => getComputedStyle(b).borderTopColor === 'rgb(59, 123, 240)').join() === 'false,true,false')
  await page.screenshot({ path: join(artifacts, '5-panel.png') })
  const before = await page.evaluate(() => window.__stage.store.project().scenes.map((s) => s.id))
  // waited for from here: it is up for a few seconds only, less than a busy machine takes to get to it
  const told = page.locator('.toast', { hasText: '没有切过去' }).waitFor({ timeout: testTimeout(60000) }); told.catch(() => {})
  await panel.getByRole('button', { name: '用这张做整套', exact: true }).click()
  await page.waitForFunction((n) => window.__stage.store.project().scenes.length === n + 6, before.length)
  // the rest drawn after the backdrop, shown it; the room empty and the quiet view as whole pictures, the things, the stickers and the gifts each on a transparent sheet
  const rest = drawn.slice(3); assert.deepEqual(rest.map((d) => [d.to, d.background, !!d.images?.[0]?.image_url?.startsWith('data:image/png')]).sort(), [...Array(2).fill(['/v1/images/edits', 'opaque', true]), ...Array(4).fill(['/v1/images/edits', 'transparent', true])]); assert.deepEqual([isGifts, isThings, isSill, isStickers, isRoom].map((f) => rest.filter(f).length), [1, 1, 1, 1, 1])
  const made = await page.evaluate(() => { const p = window.__stage.store.project(), s = window.__stage.store.get(), chat = p.scenes.at(-6); return { names: p.scenes.slice(-6).map((x) => x.name), active: s.name, images: chat.items.filter((i) => i.kind === 'image').map((i) => !!i.hidden), widgets: chat.items.filter((i) => i.kind === 'widget').map((w) => [w.type, w.look.frame]), art: p.scenes.slice(-6, -4).map((x) => x.items.find((i) => i.type === 'alert').art.map((a) => a.asset)) } })
  assert.deepEqual(made.names, ['闲聊', '游戏', '马上开播', '休息', '下播', '封面']); assert.equal(made.active, 'Mine', 'the output window is open: it stays on what is being shown')
  await told
  assert.deepEqual(made.images, [...Array(6).fill(false), false, false, false, true, true, true, true], 'the room\'s six things, the desk, two stickers out, four waiting'); assert.deepEqual(made.widgets, [['chat', 'scallop'], ['alert', 'scallop']])
  assert.ok(made.art[0].length === 3 && new Set(made.art[0]).size === 3); assert.deepEqual(made.art[1], made.art[0], 'the three gifts in the chat\'s alert and the game\'s')
  report.made = made
  // the game scene: green on a web page (the desktop app's is see-through). The wall, the frame with nothing in its hole
  // and the bar are each their own; the day's line is on the bar
  const game = await page.evaluate(async () => {
    const s = window.__stage.store.project().scenes.at(-5), [wall, frame, bar] = s.items, read = async (it) => { const im = new Image(); im.src = it.url; await im.decode(); const g = new OffscreenCanvas(im.width, im.height).getContext('2d'); g.drawImage(im, 0, 0); return [im.width, im.height, g.getImageData(im.width / 2, im.height / 2, 1, 1).data[3]] }
    return { background: s.background, wall: await read(wall), frame: (await read(frame)).slice(2), bar: (await read(bar)).slice(2), locked: [wall, frame, bar].map((i) => !!i.locked), text: s.items.find((i) => i.kind === 'text').text }
  })
  assert.deepEqual(game, { background: '#00b140', wall: [1920, 1080, 255], frame: [0], bar: [255], locked: [true, false, false], text: '今天打到第三关就睡觉' }); report.game = game
  // the line starts at the left of its box, in a video as on the stage
  const starts = await page.evaluate(async () => {
    const { paintText } = await import('/src/paint.ts'), t = window.__stage.store.project().scenes.at(-5).items.find((i) => i.kind === 'text')
    const from = (it) => { const g = new OffscreenCanvas(1920, 1080).getContext('2d'); paintText(g, it); const d = g.getImageData(0, 0, 1920, 1080).data; let x = 1920; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) x = Math.min(x, ((i - 3) / 4) % 1920); return x - it.x }
    return { left: from(t), middle: from({ ...t, align: undefined }) }
  })
  assert.ok(starts.left >= 0 && starts.left < 12 && starts.middle > 300, JSON.stringify(starts)); report.starts = starts
  // what each new scene looks like, as it goes out
  const ids = await page.evaluate(() => window.__stage.store.project().scenes.slice(-6).map((s) => s.id))
  for (const [i, id] of ids.entries()) {
    await page.evaluate((id) => window.__stage.store.switchScene(id), id)
    if (i <= 1) { await output.waitForSelector('canvas.character'); await feed() }
    if (i === 2) await page.evaluate(async () => { const { startTimer } = await import('/src/widgetFeed.ts'); const c = window.__stage.store.get().items.find((w) => w.type === 'countdown'); startTimer(c.key, 272) })
    await output.waitForTimeout(1600); await output.screenshot({ path: join(artifacts, `${i + 1}-${['chat', 'game', 'start', 'break', 'end', 'cover'][i]}.png`) })
  }
  // the game's frame taken by the mouse: the opening in the wall goes with it, in the output and in a picture of the
  // scene, and what it leaves is wall again; one undo puts it back. The bed in the chat is taken the same way
  await page.evaluate((id) => window.__stage.store.switchScene(id), ids[1]); await page.locator('.stage .placed.image[style*="clip-path"]').waitFor()
  const green = async () => {
    const shot = await output.screenshot(), sides = await page.evaluate(async (data) => {
      const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), g = new OffscreenCanvas(1920, 1080).getContext('2d'); g.drawImage(im, 0, 0)
      const isGreen = (g, x, y) => { const [r, v, b] = g.getImageData(x, y, 1, 1).data; return r < 40 && v > 140 && b < 100 }
      const { paintScene } = await import('/src/paintScene.ts'), s = window.__stage.store.get(), pictures = new Map(), c = new OffscreenCanvas(1920, 1080).getContext('2d')
      for (const i of s.items) if (i.kind === 'image') { const p = new Image(); p.src = i.url; await p.decode(); pictures.set(i.url, p) }
      paintScene(c, { ...s, items: s.items.filter((i) => i.kind === 'image') }, { pictures, canvas: () => undefined, parts: () => undefined })
      return [[100, 500], [1460, 500]].map(([x, y]) => [isGreen(g, x, y), isGreen(c, x, y)])
    }, shot.toString('base64')); return sides
  }
  await output.waitForTimeout(600); assert.deepEqual(await green(), [[true, true], [false, false]])
  const drag = async (find, dx, dy, inside = false) => {
    const { x, y } = await page.evaluate(({ find, inside }) => { const { store } = window.__stage, s = store.get(), i = s.items.find((i) => i.name === find), r = document.querySelector('.stage').getBoundingClientRect(), k = r.width / s.width; return { x: r.x + (i.x + i.w * .3) * k, y: r.y + (i.y + i.h * (i.hole && !inside ? i.hole.y / 2 : .5)) * k, k } }, { find, inside })
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up()
  }
  const where = (name) => page.evaluate((name) => { const i = window.__stage.store.get().items.find((i) => i.name === name); return [i.x, i.y] }, name)
  await panel.getByRole('button', { name: '关闭', exact: true }).click()  // it lies over the left of the stage
  const from = await where('游戏框'); await page.evaluate(() => window.__stage.store.select(null)); await drag('游戏框', 100, 0, true); assert.deepEqual(await where('游戏框'), from, 'a press on the game only selects the frame'); await drag('游戏框', 100, 0, true); const inside = await where('游戏框'); assert.ok(inside[0] > from[0] + 60, 'selected, it is taken anywhere'); await page.evaluate(() => { const { store } = window.__stage; store.undo(); store.select(null) }); assert.deepEqual(await where('游戏框'), from); await drag('游戏框', 100, 0); const to = await where('游戏框'); assert.ok(to[0] > from[0] + 60, JSON.stringify([from, to]))
  await output.waitForTimeout(600); assert.deepEqual(await green(), [[false, false], [true, true]], 'the hole went with it'); await output.screenshot({ path: join(artifacts, '7-frame-moved.png') })
  await page.evaluate(() => window.__stage.store.undo()); assert.deepEqual(await where('游戏框'), from)
  // the bar made smaller by its corner: the line on it smaller as much, in its place on it; one step back
  const strip = () => page.evaluate(() => { const [bar, line] = ['image', 'text'].map((k) => window.__stage.store.get().items.find((i) => i.kind === k && i.group)); return { bar: [bar.x, bar.y, bar.w, bar.h], line: [line.x, line.y, line.w, line.h, line.size], id: bar.id, share: [(line.x - bar.x) / bar.w, (line.y - bar.y) / bar.h, line.w / bar.w, line.size / bar.w] } })
  const plain = await strip(); await page.evaluate((id) => window.__stage.store.select(id), plain.id)
  const corner = await page.locator('.handle.ne').boundingBox(), [cx, cy] = [corner.x + corner.width / 2, corner.y + corner.height / 2]
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 6 }); await page.mouse.move(cx - 160, cy, { steps: 8 }); await page.mouse.up()
  assert.equal(await page.evaluate(() => String(getSelection())), '', 'no letters picked by the drag')
  const less = await strip(); assert.ok(less.bar[2] < plain.bar[2] * .9 && less.line[4] < plain.line[4], JSON.stringify([plain, less])); assert.ok(less.share.every((v, i) => Math.abs(v - plain.share[i]) < .004), JSON.stringify([plain.share, less.share])); await page.screenshot({ path: join(artifacts, '7-bar-smaller.png') })
  await page.evaluate(() => window.__stage.store.undo()); const undone = await strip(); assert.deepEqual([undone.bar, undone.line], [plain.bar, plain.line])
  await page.evaluate((id) => window.__stage.store.switchScene(id), ids[0]); await page.waitForTimeout(400)
  const bed = await where('摆设 4'); await drag('摆设 4', -30, -60); const moved = await where('摆设 4'); assert.ok(moved[1] < bed[1] - 40, JSON.stringify([bed, moved])); await page.screenshot({ path: join(artifacts, '8-bed-moved.png') })
  await page.evaluate(() => window.__stage.store.undo()); assert.deepEqual(await where('摆设 4'), bed); report.moved = 'the frame with its hole, the bed'
  // the title is still a text: the same letters and edge on the stage, in the output and in a video; kept in a project
  await page.evaluate((id) => window.__stage.store.switchScene(id), ids[2]); await output.waitForFunction(() => document.querySelectorAll('.text-item').length === 2 && document.querySelector('.text-item').textContent === '马上开播')
  const css = (target) => target.evaluate(() => [...document.querySelectorAll('.stage .text-item')].map((e) => { const s = getComputedStyle(e); return [s.fontFamily.includes('Yuanti SC'), s.fontFamily.includes('Hiragino Maru'), s.color, s.backgroundColor, s.webkitTextStrokeColor, parseFloat(s.webkitTextStrokeWidth) > 10, s.paintOrder.startsWith('stroke')] }))
  const styled = await css(output); assert.deepEqual(styled[0], [true, false, 'rgb(252, 250, 254)', 'rgba(0, 0, 0, 0)', 'rgb(138, 95, 171)', true, true]); assert.deepEqual([styled[1][0], styled[1][2], styled[1][3], styled[1][5]], [true, 'rgb(74, 58, 102)', 'rgb(252, 250, 254)', false]); assert.deepEqual(await css(page), styled)
  const kept = await page.evaluate(async () => {
    const { paintText } = await import('/src/paint.ts'), { projectFile, openProject } = await import('/src/project.ts'), { store } = window.__stage, t = store.get().items.find((i) => i.kind === 'text')
    const seen = (it) => { const g = new OffscreenCanvas(1920, 1080).getContext('2d'); paintText(g, it); const d = g.getImageData(0, 0, 1920, 1080).data, n = { edge: 0, fill: 0 }; for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { if (d[i] === 138 && d[i + 1] === 95 && d[i + 2] === 171) n.edge++; if (d[i] === 252 && d[i + 1] === 250 && d[i + 2] === 254) n.fill++ } return n }
    const opened = (await openProject(new File([await projectFile(store.project())], 'x.livstage'))).project.scenes, back = opened.at(-4).items.find((i) => i.kind === 'text')
    return { hole: [opened, store.project().scenes].map((all) => JSON.stringify(all.at(-5).items[1].hole)), edged: seen(t), plain: seen({ ...t, edge: undefined }), back: [back.text, back.font, back.edge] }
  })
  assert.ok(kept.edged.edge > 2000 && kept.edged.fill > 2000 && kept.plain.edge === 0, JSON.stringify(kept)); assert.ok(kept.hole[0] && kept.hole[0] === kept.hole[1]); assert.deepEqual(kept.back, ['马上开播', 'round', '#8a5fab']); report.title = kept
  // saved again by a version from before the gifts' pictures and the curtain: the pictures it knows get numbers of its own,
  // the others' files are gone and their names stay. It opens, without those, never with some other picture for them
  const again = await page.evaluate(async () => {
    const { projectFile, openProject } = await import('/src/project.ts'), { packFiles, unpackFiles } = await import('/src/archive.ts'), { store } = window.__stage
    const files = await unpackFiles(new File([await projectFile(store.project())], 'x.livstage')), manifest = JSON.parse(await files.get('project.json').text())
    const pictures = [], renamed = new Map(), known = (id) => { if (!renamed.has(id)) { const p = manifest.pictures.find((x) => x.id === id), n = 'p' + pictures.length; pictures.push({ ...p, id: n, entry: 'pictures/' + n }); renamed.set(id, n); files.set('new/' + n, files.get(p.entry)) } return renamed.get(id) }
    for (const s of manifest.scenes) { if (s.backgroundAsset) { s.backgroundAsset = known(s.backgroundAsset); s.background = s.background.replace(/picture:[^"')]+/, 'picture:' + s.backgroundAsset) } for (const i of s.items) if (i.kind === 'image') { i.asset = known(i.asset); i.url = 'picture:' + i.asset } }
    for (const p of manifest.pictures) files.delete(p.entry)
    for (const p of pictures) { files.set(p.entry, files.get('new/' + p.id)); files.delete('new/' + p.id) }
    const had = manifest.pictures.length; manifest.pictures = pictures; files.set('project.json', new Blob([JSON.stringify(manifest)]))
    const back = (await openProject(new File([await packFiles(files)], 'x.livstage'))).project.scenes.slice(-6)
    return { left: had - pictures.length, art: back.flatMap((s) => s.items.filter((i) => i.type === 'alert').map((i) => i.art ?? null)), stickers: back.map((s) => s.wipe.stickers.length), backgrounds: back.filter((s) => s.background.includes('blob:')).length }
  })
  assert.ok(again.left > 0, JSON.stringify(again)); assert.deepEqual(again.art, [null, null]); assert.ok(again.stickers.every((n) => n === 0), JSON.stringify(again)); assert.ok(again.backgrounds >= 5)
  // its outline taken off in the panel on the right, its words typed anew; both undone
  const title = () => page.evaluate(() => { const t = window.__stage.store.get().items.find((i) => i.kind === 'text'); return [t.text, t.edge ?? null, t.font] })
  await page.evaluate(() => { const { store } = window.__stage; store.select(store.get().items.find((i) => i.kind === 'text').id) })
  await page.getByRole('button', { name: '不描边', exact: true }).click(); await page.locator('label.field', { hasText: '内容' }).locator('textarea').fill('快开始了')
  assert.deepEqual(await title(), ['快开始了', null, 'round'])
  await page.evaluate(() => { window.__stage.store.undo(); window.__stage.store.undo() }); assert.deepEqual(await title(), ['马上开播', '#8a5fab', 'round'])
  // one undo: all six gone, the scene before back
  await page.evaluate(() => window.__stage.store.undo())
  assert.deepEqual(await page.evaluate(() => window.__stage.store.project().scenes.map((s) => s.id)), before)
  assert.deepEqual(errors, []); console.log(JSON.stringify({ ok: true, ...report }))
} catch (error) {
  await opened.page?.screenshot({ path: join(artifacts, 'failed.png') }).catch(() => {}); console.error(JSON.stringify(report)); throw error
} finally { await opened.close?.() }
