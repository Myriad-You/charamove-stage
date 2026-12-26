// The editor open in a browser with a (pretend) text model and image service, for the checks of 一句话生成整套 (kit.mjs,
// kit-retry.mjs): what was asked of the image service (`drawn`), and `service.answer` to have it answer otherwise. The
// pictures it returns are made here, or taken from STAGE_KIT_SAMPLES.
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const samples = process.env.STAGE_KIT_SAMPLES
const PLAN = { place: 'a small bedroom in soft pastel colours: a window with tied curtains, the end of a bed with a plush sheep', waitView: 'the window seen close, curtains tied at the sides, a plain evening sky',
  palette: { wall: '#f3eefa', paper: '#fcfafe', line: '#8a5fab', fill1: '#fcdbef', fill2: '#d1bce9', ink: '#4a3a66', accent: '#b03c78' },
  stickers: ['a stack of books with a mug', 'two tulips with a ribbon', 'a ribbon bow', 'a star on a cord', 'a sleeping plush sheep', 'an envelope with a heart'],
  gifts: ['a small letter', 'a present box with a big ribbon', 'a key on a ribbon'],
  words: { start: '马上开播', startSub: '今晚唱歌，先去倒杯水吧', break: '休息一下', breakSub: '马上回来', end: '今天就到这里', endSub: '下次见', thanks: '谢谢 {name}', done: '开始啦！', game: '今天打到第三关就睡觉', cover: '今晚打游戏' } }
const file = async (name) => (await readFile(join(samples, name))).toString('base64')
/** which of the two see-through sheets is asked for: the gifts' */
export const isGifts = (body) => body.background === 'transparent' && /in one row across the middle/.test(body.prompt)
/** the other sheets, the room's things and the quiet screens'; the two views with nothing in them */
export const isThings = (body) => body.background === 'transparent' && /two rows of three, each in its own third/.test(body.prompt), isSill = (body) => body.background === 'transparent' && /five separate things in one row/.test(body.prompt)
export const isRoom = (body) => /with nothing in it: only the bare wall/.test(body.prompt), isStickers = (body) => body.background === 'transparent' && !isGifts(body) && !isThings(body) && !isSill(body)
/** `open` is called with the page's things as soon as they are there, so the caller can close them whatever happens */
export async function openKit(open) {
  const errors = [], drawn = [], service = { plan: () => JSON.stringify(PLAN), answer: () => null }
  let pictures
  const port = await freePort(), server = await startVite({ port }); open({ close: () => server.kill('SIGTERM') })
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }); open({ close: async () => { await browser.close(); server.kill('SIGTERM') } })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => {
    if (location.origin === 'null') return
    localStorage.setItem('livliv-stage:coached', '1'); localStorage.setItem('livliv-stage:locale', 'zh-Hans')
    if (!localStorage.getItem('livliv-stage:brain')) localStorage.setItem('livliv-stage:brain', JSON.stringify({ kind: 'openai', provider: 'openai', base: 'https://model.test/v1', key: 'k', model: 'm' }))
  })
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'model.test') {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: CORS })
      const body = route.request().postDataJSON()
      if (url.pathname.startsWith('/v1/images/')) {
        drawn.push({ ...body, to: url.pathname })
        // answer: a number (that status, no picture), one of the pictures' names, or nothing for the one that is meant; it may take its time
        const said = await service.answer(body, drawn.length)
        const name = said || (isGifts(body) ? 'gifts' : isThings(body) ? 'things' : isSill(body) ? 'sill' : isRoom(body) ? 'room' : body.background === 'transparent' ? 'sheet' : body.prompt.startsWith('The attached') ? 'wait' : 'set')
        const reply = typeof said === 'number' ? { status: said, body: '{}' } : { body: JSON.stringify({ data: [{ b64_json: pictures[body.size === '864x1536' ? `${name}Tall` : name] }] }) }
        // one given up meanwhile can't be answered
        return route.fulfill({ contentType: 'application/json', headers: CORS, ...reply }).catch(() => {})
      }
      return route.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ choices: [{ message: { content: service.plan() } }] }) })
    }
    return ['127.0.0.1', 'localhost'].includes(url.hostname) || /^(blob|data):/.test(url.href) ? route.continue() : route.abort()
  })

  const page = await context.newPage(); open({ page }); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })

  // what the service gives back: the samples, or flat pictures made here; the sheets always laid out here, two rows of three and a
  // row of three
  pictures = await page.evaluate(async (given) => {
    const b64 = async (c) => { const b = await c.convertToBlob({ type: 'image/png' }); return new Promise((done) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(',')[1]); r.readAsDataURL(b) }) }
    const flat = (wall, floor, thing) => { const c = new OffscreenCanvas(1536, 864), g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 1536, 864); g.fillStyle = floor; g.fillRect(0, 700, 1536, 164); g.fillStyle = thing; g.fillRect(1150, 260, 300, 440); return c }
    const sheet = new OffscreenCanvas(1024, 1024), g = sheet.getContext('2d')
    for (let i = 0; i < 6; i++) {
      const cx = 170 + (i % 3) * 342, cy = 256 + Math.floor(i / 3) * 512
      if (given) { const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${given.stickers[i]}`)).blob()), k = Math.min(260 / img.width, 360 / img.height); g.drawImage(img, cx - img.width * k / 2, cy - img.height * k / 2, img.width * k, img.height * k) }
      else { g.fillStyle = ['#f7b6cf', '#ffe08a', '#d1bce9', '#f49ac1', '#ffffff', '#fcfafe'][i]; g.strokeStyle = '#8a5fab'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 110, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = 'rgb(255 255 255 / .4)'; g.fillRect(cx - 40, cy - 40, 80, 80) }
    }
    const gifts = new OffscreenCanvas(1024, 1024), h = gifts.getContext('2d')
    for (let i = 0; i < 3; i++) {
      const cx = 170 + i * 342
      if (given) { const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${given.gifts[i]}`)).blob()), k = Math.min(290 / img.width, 330 / img.height); h.drawImage(img, cx - img.width * k / 2, 512 - img.height * k / 2, img.width * k, img.height * k) }
      else { h.fillStyle = ['#ff0000', '#00ff00', '#0000ff'][i]; h.fillRect(cx - 100, 400, 200, 224) }
    }
    // two rows of three large ones, and five in a row, the outer two hanging
    const things = new OffscreenCanvas(1536, 1024), t = things.getContext('2d'), sill = new OffscreenCanvas(1536, 1024), l = sill.getContext('2d')
    const thing = (g, colour, x, y, w, h) => { g.fillStyle = colour; g.strokeStyle = '#8a5fab'; g.lineWidth = 5; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h) }
    for (let i = 0; i < 6; i++) thing(t, ['#fcdbef', '#d1bce9', '#ffe6a8', '#fcdbef', '#fcfafe', '#f3d9b8'][i], 70 + (i % 3) * 510, i < 3 ? 70 : 580, [380, 360, 370, 400, 280, 300][i], [370, 220, 150, 330, 360, 260][i])
    for (let i = 0; i < 5; i++) thing(l, ['#fcdbef', '#fcfafe', '#ffe6a8', '#d1bce9', '#fcdbef'][i], [30, 330, 600, 1010, 1300][i], i % 4 ? 400 : 100, [200, 180, 340, 220, 200][i], i % 4 ? 280 : 800)
    const room = await b64(flat('#f3eefa', '#d1bce9', '#f3eefa'))
    const set = given?.set ?? await b64(flat('#f3eefa', '#d1bce9', '#fcdbef')), wait = given?.wait ?? await b64(flat('#d1bce9', '#fcfafe', '#f7b6cf'))
    // for an upright stage: the middle of the same picture, 9:16
    const tall = async (data) => { const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = new OffscreenCanvas(864, 1536), k = Math.max(864 / img.width, 1536 / img.height); c.getContext('2d').drawImage(img, (864 - img.width * k) / 2, 0, img.width * k, img.height * k); return b64(c) }
    return { gifts: await b64(gifts), things: await b64(things), sill: await b64(sill), room, roomTall: await tall(room), set, wait, setTall: await tall(set), waitTall: await tall(wait), sheet: await b64(sheet) }
  }, samples ? { set: await file('room.png'), wait: await file('wait.png'), stickers: await Promise.all(['books', 'tulips', 'bow', 'star', 'sleep', 'letter'].map((n) => file(`${n}.png`))), gifts: await Promise.all(['letter', 'star', 'bow'].map((n) => file(`${n}.png`))) } : null)
  // a character the AI speaks for: the label says so on this build too
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter } = await import('/src/scene.ts'), { samples } = await import('/src/library.ts'), p = samples()[0], s = { ...emptyScene(), name: 'Mine', background: '#efe7f8' }
    store.replace({ ...s, items: [newCharacter(s, p.name, p.model, p.persona, .5, p.card)] })
  })
  await page.waitForFunction(async () => [...(await import('/src/actors.ts')).actors.values()].some((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
  return { page, context, drawn, service, errors }
}
