// 音效, as a streamer meets them: the card opened from the bar, a pad pressed and stopped, the volume turned while one
// plays, a file of their own added, renamed and kept over a reload, one too long and one that is no sound refused, one
// played by its number (what a hotkey and the control API do: desktop/test/stage-api.mjs asks over HTTP); and what is
// pressed while a recording runs is heard in the video, whole though pressed in a wait the video leaves out.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = process.env.STAGE_SOUNDS_SHOTS || await mkdtemp(join(tmpdir(), 'stage-sounds-')), errors = [], report = { artifacts }
await mkdir(artifacts, { recursive: true })
/** a tone of so many seconds, as a WAV file */
const tone = (secs, rate = 8000) => {
  const n = Math.round(secs * rate), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / rate * 2 * Math.PI * 440) * 9000), 44 + i * 2)
  return b
}
let server, browser
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => { if (location.origin === 'null') return; localStorage.setItem('livliv-stage:coached', '1'); if (!localStorage.getItem('livliv-stage:locale')) localStorage.setItem('livliv-stage:locale', 'zh-Hans') })
  await context.route('**/*', (route) => { const url = route.request().url(); return ['127.0.0.1', 'localhost'].includes(new URL(url).hostname) || /^(blob|data):/.test(url) ? route.continue() : route.abort() })
  const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + port, { waitUntil: 'networkidle' })
  await page.evaluate(async () => { const { store, emptyScene } = await import('/src/scene.ts'); store.replace({ ...emptyScene(), width: 640, height: 360, name: 'Sounds', items: [{ id: 't', kind: 'text', text: 'x', size: 20, color: '#8fb6c9', bg: 'transparent', x: 0, y: 0, w: 40, h: 30 }] }) })
  const now = () => page.evaluate(async () => { const s = (await import('/src/sounds.ts')).sounds(); return { list: s.list, volume: s.volume, playing: [...s.playing], error: s.error } })
  const open = async () => { await page.locator('[data-tool=sounds]').click(); await page.locator('.sounds-panel').waitFor() }
  const card = page.locator('.sounds-panel'), pad = (name) => card.getByRole('button', { name, exact: true })
  const pressed = (name, value) => page.waitForFunction(([name, value]) => [...document.querySelectorAll('.sound-pad')].some((b) => b.title === name && b.getAttribute('aria-pressed') === value), [name, String(value)])
  await page.evaluate(async () => { window.heard = []; (await import('/src/sounds.ts')).onSound((h) => window.heard.push(h)) })

  // the four that come with it: pressed, a long one plays until pressed again
  await open(); assert.deepEqual(await card.locator('.sound-pad b').allTextContents(), ['叮', '鼓点', '掌声', '失败', '加音效'])
  await page.screenshot({ path: join(artifacts, 'card.png') })
  // their files: as long as the list says, heard, never clipped, silent at the end
  report.files = await page.evaluate(async () => {
    const { MADE } = await import('/src/sounds.ts'), out = {}
    for (const s of MADE) {
      const pcm = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await (await fetch(`/src/assets/sounds/${s.made}.mp3`)).arrayBuffer())).getChannelData(0)
      let peak = 0, end = 0; pcm.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); if (i > pcm.length - 480) end = Math.max(end, Math.abs(v)) })
      out[s.id] = { off: Math.abs(pcm.length / 48000 - s.secs), peak, end }
    }
    return out
  })
  for (const [id, f] of Object.entries(report.files)) assert.ok(f.off < .1 && f.peak > .2 && f.peak < .9 && f.end < .01, id + JSON.stringify(f))
  await pad('掌声').click(); await pressed('掌声', true); await page.waitForFunction(() => window.heard.length === 1); await page.screenshot({ path: join(artifacts, 'playing.png') })
  await card.getByLabel('音效音量').fill('0.4'); assert.equal((await now()).volume, .4)
  await pad('掌声').click(); await pressed('掌声', false)
  report.stopped = await page.evaluate(() => { const [h] = window.heard; return { who: h.who, lasted: h.stop - h.start, gain: h.gain.map((g) => g.value) } })
  assert.equal(report.stopped.who, 'sound'); assert.ok(report.stopped.lasted > 0); assert.equal(report.stopped.gain[0], .7); assert.equal(report.stopped.gain.at(-1), .4)
  // a short one goes out by itself
  await pad('叮').click(); await pressed('叮', true); await pressed('叮', false)

  // one of your own: too long and no sound at all are refused in words, a good one stands after the others
  const files = card.locator('input[type=file]')
  await files.setInputFiles({ name: 'long.wav', mimeType: 'audio/wav', buffer: tone(31) }); await card.getByRole('alert').filter({ hasText: '最长 30 秒' }).waitFor()
  await files.setInputFiles({ name: 'no.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a sound') }); await card.getByRole('alert').filter({ hasText: '读不出声音' }).waitFor()
  assert.equal((await now()).list.length, 4)
  // several at once: the ones refused are named, though the last went in
  await files.setInputFiles([{ name: 'long.wav', mimeType: 'audio/wav', buffer: tone(31) }, { name: 'short.wav', mimeType: 'audio/wav', buffer: tone(1) }]); await pad('short').waitFor(); await card.getByRole('alert').filter({ hasText: 'long.wav：' }).waitFor()
  await page.evaluate(async () => { const { sounds, removeSound } = await import('/src/sounds.ts'); removeSound(sounds().list.at(-1).id) })
  await files.setInputFiles({ name: 'horn.wav', mimeType: 'audio/wav', buffer: tone(1) }); await pad('horn').waitFor(); assert.equal(await card.getByRole('alert').count(), 0)
  await card.getByRole('button', { name: '改名和删除', exact: true }).click(); await card.getByLabel('「horn」的名字', { exact: true }).fill('开场号角')
  await card.getByRole('button', { name: '删除「鼓点」', exact: true }).click(); await page.screenshot({ path: join(artifacts, 'sorting.png') }); await card.getByRole('button', { name: '完成', exact: true }).click()
  await page.reload({ waitUntil: 'networkidle' }); await open(); assert.deepEqual(await card.locator('.sound-pad b').allTextContents(), ['叮', '掌声', '失败', '开场号角', '加音效']); assert.equal((await now()).volume, .4)
  await pad('开场号角').click(); await pressed('开场号角', true); await pressed('开场号角', false); assert.equal((await now()).error, '')

  // by its place, as a hotkey or the control API asks; no such place is a 404
  report.places = await page.evaluate(async () => { const { performStageCommand, stageState } = await import('/src/control.ts'); return [performStageCommand({ do: 'sound', id: '5' }), performStageCommand({ do: 'sound', id: '9' }).status, stageState().sounds.map((s) => s.id + s.name)] })
  assert.deepEqual(report.places, [{ ok: true }, 404, ['1叮', '3掌声', '4失败', '5开场号角']]); await pressed('开场号角', true); await pressed('开场号角', false)

  // a removed file of your own is gone from the browser
  await card.getByRole('button', { name: '改名和删除', exact: true }).click(); const own = (await now()).list.at(-1).id
  await card.getByRole('button', { name: '删除「开场号角」', exact: true }).dblclick(); await page.waitForTimeout(600); assert.equal((await now()).list.length, 4, 'a double click asks, and no more'); await page.screenshot({ path: join(artifacts, 'sure.png') })
  await card.getByRole('button', { name: '删除「开场号角」：再点一次', exact: true }).click(); await page.waitForFunction(async (id) => !(await (await import('/src/vault.ts')).getAsset(id)), own)
  await card.getByRole('button', { name: '放回自带的音效', exact: true }).click(); await card.getByRole('button', { name: '完成', exact: true }).click(); assert.deepEqual((await now()).list.map((s) => s.id), ['ding', 'drums', 'applause', 'fail'])

  // pressed while recording: heard in the video where it was pressed, and silent before
  report.video = await page.evaluate(async () => {
    const { record } = await import('/src/tape.ts'), { playAt, setVolume } = await import('/src/sounds.ts'), { renderTake } = await import('/src/render.ts')
    setVolume(1); const r = await record(false); await new Promise((done) => setTimeout(done, 1500)); playAt(2); await new Promise((done) => setTimeout(done, 1800))
    const take = await r.stop(), { file } = await renderTake(take, 'sounds', () => {}, new AbortController().signal), buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer()), pcm = buf.getChannelData(0)
    const loud = (from, to) => { let sum = 0, n = 0; for (let i = Math.round(from * 48000); i < to * 48000 && i < pcm.length; i++, n++) sum += pcm[i] ** 2; return Math.sqrt(sum / Math.max(1, n)) }
    return { clips: take.clips.length, before: loud(0, 1), after: loud(2, 3) }
  })
  assert.equal(report.video.clips, 1); assert.ok(report.video.before < .001 && report.video.after > .01, JSON.stringify(report.video))
  // a wait left out of the video, a second to three seconds in: applause pressed in it plays whole after it; one stopped by
  // hand lasts as long as it did; one going before the recording began is there from the video's start
  report.wait = await page.evaluate(async () => {
    const { record, onTape } = await import('/src/tape.ts'), { playAt } = await import('/src/sounds.ts'), { renderTake } = await import('/src/render.ts'), rest = (ms) => new Promise((done) => setTimeout(done, ms))
    const cut = (take) => { take.cuts.length = 0; take.cuts.push({ from: take.t0 + 1000, to: take.t0 + 3000 }); take.seconds = onTape(take, performance.now()) }
    const heard = async (take) => { const { file } = await renderTake(take, 'wait', () => {}, new AbortController().signal), pcm = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer())).getChannelData(0)
      return Array.from({ length: 8 }, (_, k) => { let sum = 0; for (let i = k * 24000; i < (k + 1) * 24000; i++) sum += (pcm[i] ?? 0) ** 2; return Math.sqrt(sum / 24000) > .01 }) }
    let r = await record(false); await rest(1500); playAt(3); await rest(4000); let take = await r.stop(); cut(take); const whole = await heard(take)
    r = await record(false); await rest(1500); playAt(3); await rest(700); playAt(3); await rest(2800); take = await r.stop(); cut(take); const stopped = await heard(take)
    playAt(3); await rest(500); r = await record(false); await rest(3800); take = await r.stop(); const before = await heard(take)
    return { whole, stopped, before }
  })
  // by half seconds
  assert.deepEqual(report.wait.whole.slice(0, 6), [false, false, true, true, true, true]); assert.deepEqual(report.wait.stopped.slice(0, 6), [false, false, true, true, false, false]); assert.ok(report.wait.before[0] && report.wait.before[3])
  // its file can't be had: the card says so, and it plays once it can
  const gone = (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
  await page.reload({ waitUntil: 'networkidle' }); await page.route('**/sounds/ding.mp3*', gone); const ready = page.waitForResponse(/applause\.mp3/); await open(); assert.equal((await ready).status(), 200, 'here before it is pressed'); await pad('叮').click(); await card.getByText('「叮」放不出来').waitFor(); await page.unroute('**/sounds/ding.mp3*', gone)
  await page.evaluate(async () => { window.heard = []; (await import('/src/sounds.ts')).onSound((h) => window.heard.push(h)) }); await pad('叮').click(); await page.waitForFunction(() => window.heard.length === 1)
  assert.deepEqual(errors, []); console.log(JSON.stringify(report, null, 1))
} finally { await browser?.close(); server?.kill() }
