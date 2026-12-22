// The curtain between two scenes: what a project may keep of it (src/wipe.ts), how it is drawn (src/wipePaint.ts) and
// when the scene behind it changes (src/cut.ts).
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import type { Scene } from '../src/scene'
import { CLOSE, HOLD, readWipe, tapedTime, WIPE, wipeTime, type Wipe } from '../src/wipe'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
Object.assign(globalThis, { location: { search: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost' }, BroadcastChannel: undefined, window: globalThis, addEventListener: () => {}, document: { activeElement: null, documentElement: {} }, HTMLElement: class {} })
const { store, loadable, emptyScene } = await import('../src/scene'), { goTo, onWipe, wipesNow } = await import('../src/cut'), { paintWipe, sheets, wipeSize } = await import('../src/wipePaint')

const wipe: Wipe = { wall: '#f3eefa', paper: '#fcfafe', line: '#8a5fab', fill1: '#fcdbef', fill2: '#d1bce9', stickers: [{ key: 'a', url: 'blob:a' }] }

test('a curtain as saved: whole or none, at most three stickers, and older scenes as they were', () => {
  assert.deepEqual(readWipe(wipe), wipe); assert.deepEqual(readWipe({ ...wipe, off: true, more: 1 }), { ...wipe, off: true }); assert.deepEqual(readWipe({ ...wipe, off: 'yes' }), wipe)
  for (const bad of [undefined, null, 7, 'x', [], {}, { ...wipe, line: 'red' }, { ...wipe, wall: 'url(x)' }, { ...wipe, fill2: undefined }]) assert.equal(readWipe(bad), undefined, JSON.stringify(bad))
  assert.deepEqual(readWipe({ ...wipe, stickers: [1, { key: '' , url: '' }, ...['a', 'b', 'c', 'd'].map((key) => ({ key, url: 'u', w: 3 }))] })!.stickers, ['a', 'b', 'c'].map((key) => ({ key, url: 'u' })))
  assert.deepEqual(readWipe({ ...wipe, stickers: 'x' })!.stickers, [])
  const plain = JSON.parse(JSON.stringify(emptyScene()))
  assert.ok(!('wipe' in loadable(structuredClone(plain))!)); assert.ok(!('wipe' in loadable({ ...structuredClone(plain), wipe: { wall: 'no' } })!)); assert.deepEqual(loadable({ ...structuredClone(plain), wipe })!.wipe, wipe)
})

/** the parts of a canvas it uses, keeping each filled shape's points and each drawn picture */
function paper() {
  const shapes: { colour: string; xs: number[] }[] = [], drawn: number[][] = []
  let xs: number[] = [], at = [0, 0]
  const move = (x: number) => { xs.push(x) }
  const g = { fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '', beginPath() { xs = [] }, closePath() {}, moveTo: move, lineTo: move, arc(x: number) { move(x) }, bezierCurveTo(_a: number, _b: number, _c: number, _d: number, x: number) { move(x) }, quadraticCurveTo(_a: number, _b: number, x: number) { move(x) }, arcTo: move,
    fill() { shapes.push({ colour: g.fillStyle, xs }) }, stroke() {}, fillRect(x: number, _y: number, w: number) { shapes.push({ colour: g.fillStyle, xs: [x, x + w] }) }, strokeRect() {}, save() {}, restore() {}, translate(x: number, y: number) { at = [x, y] }, rotate() {}, drawImage() { drawn.push(at) } }
  return { g: g as unknown as CanvasRenderingContext2D, shapes, drawn }
}
test('it covers all of the picture while it stands, on any shape of stage, and is off it before and after', () => {
  for (const [W, H] of [[1920, 1080], [1080, 1920], [1080, 1080], [640, 360], [3440, 1440]]) {
    const { past, band } = wipeSize(W, H)
    for (const t of [CLOSE, CLOSE + HOLD / 2, CLOSE + HOLD]) for (const s of Object.values(sheets(W, H, t))) assert.ok(s.x0 <= -past + .01 && s.x1 >= W + past - .01, `${W}×${H} at ${t}: ${JSON.stringify(s)}`)
    assert.ok(past > band + wipeSize(W, H).rise, 'its band and its scallops are past the edge')
    const { g, shapes, drawn } = paper(); paintWipe(g, W, H, wipe, CLOSE + 10, new Map([['a', { width: 100, height: 80 } as HTMLImageElement]]))
    const wall = shapes.find((s) => s.colour === wipe.wall)!; assert.ok(Math.min(...wall.xs) <= 0 && Math.max(...wall.xs) >= W, 'nothing but the set\'s wall in the picture')
    assert.deepEqual(drawn, [[W / 2, H / 2]], 'its sticker in the middle')
    const before = sheets(W, H, 0), after = sheets(W, H, WIPE)
    assert.ok(before.first.x1 <= 0 && before.paper.x1 <= 0 && after.first.x0 >= W && after.paper.x0 >= W)
    // the sheet in front stays in front, both only ever on their way across
    let last = sheets(W, H, 0)
    for (let t = 5; t <= WIPE; t += 5) { const now = sheets(W, H, t); assert.ok(now.first.x0 >= last.first.x0 && now.paper.x0 >= last.paper.x0 && now.first.x1 >= now.paper.x1 - .01 || t > CLOSE, `${t}`); last = now }
  }
  const { g, shapes } = paper(); paintWipe(g, 1920, 1080, wipe, 0, new Map()); paintWipe(g, 1920, 1080, wipe, WIPE, new Map()); assert.equal(shapes.length, 0)
  paintWipe(g, 1920, 1080, wipe, CLOSE, new Map()); assert.ok(shapes.length > 3, 'without its stickers all the same')
})

test('it waits closed for the scene, however late; in a video by the moment the scene changed', () => {
  assert.deepEqual([wipeTime({ at: 100, open: null }, 90), wipeTime({ at: 100, open: null }, 300), wipeTime({ at: 100, open: null }, 100 + CLOSE + 900)], [0, 200, CLOSE])
  const at = 1000, open = at + CLOSE + 400 + HOLD
  assert.deepEqual([wipeTime({ at, open }, at + CLOSE + 300), wipeTime({ at, open }, open), wipeTime({ at, open }, open + 100)], [CLOSE, CLOSE + HOLD, CLOSE + HOLD + 100])
  assert.ok(wipeTime({ at, open: null }, at + 60_000) >= WIPE, 'an editor gone: it opens by itself')
  const taped = { id: 'x', wipe, at: 2, cover: 2.6 }, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < .01, `${a} ${b}`)
  near(tapedTime(taped, 2.6), CLOSE); near(tapedTime(taped, 2.5), CLOSE - 100); near(tapedTime(taped, 2.6 + HOLD / 1000), CLOSE + HOLD); near(tapedTime({ ...taped, cover: null }, 2.2), 200); near(tapedTime({ ...taped, cover: null }, 9), CLOSE)
})

test('the scene changes when all is covered, to the one asked for last; at once when nobody is watching', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  try {
    const plain: Scene = { ...emptyScene(), id: 's0' }, with_ = (id: string, w: Wipe | undefined = wipe): Scene => ({ ...emptyScene(), id, ...(w ? { wipe: w } : {}) })
    store.replaceProject({ active: 's0', scenes: [plain, with_('s1'), with_('s2'), { ...with_('s3'), wipe: { ...wipe, off: true } }] })
    const on = () => store.get().id
    // editing, no output: at once, no curtain
    assert.equal(goTo('s1'), true); assert.deepEqual([on(), wipesNow().length], ['s1', 0]); assert.equal(goTo('s1'), false); assert.equal(goTo('none'), false)
    store.setMode('show')
    // one without, and one it was taken off: a cut
    goTo('s0'); assert.deepEqual([on(), wipesNow().length], ['s0', 0]); goTo('s3'); assert.deepEqual([on(), wipesNow().length], ['s3', 0])
    const heard: (number | null)[] = [], off = onWipe((p) => heard.push(p.open))
    goTo('s1'); mock.timers.tick(CLOSE - 1); assert.equal(on(), 's3', 'not before it is covered'); mock.timers.tick(1); assert.equal(on(), 's1')
    assert.deepEqual(heard, [null, 1_000_000 + CLOSE + HOLD]); mock.timers.tick(WIPE); assert.equal(wipesNow().length, 0); off()
    // twice in a row: one curtain, only the last one shown
    const seen: string[] = [], stop = store.subscribe(() => { if (seen.at(-1) !== on()) seen.push(on()) })
    goTo('s2'); mock.timers.tick(200); goTo('s0'); assert.equal(wipesNow().length, 1); mock.timers.tick(CLOSE); assert.deepEqual(seen, ['s0'])
    // another while it opens: a second follows the first
    mock.timers.tick(HOLD); goTo('s1'); assert.equal(on(), 's0'); assert.equal(wipesNow().length, 2); mock.timers.tick(CLOSE); assert.equal(on(), 's1'); mock.timers.tick(WIPE)
    // changed some other way meanwhile (in OBS): it stays there
    goTo('s2'); mock.timers.tick(100); store.switchScene('s0'); mock.timers.tick(WIPE * 2); assert.equal(on(), 's0'); stop()
    // the tick, and an undo of it
    store.setWipe('s1', false); assert.equal(store.project().scenes[1].wipe?.off, true); store.setWipe('s1', true); assert.deepEqual(store.project().scenes[1].wipe, wipe); store.setWipe('s0', false); assert.ok(!('wipe' in store.project().scenes[0]))
    store.setMode('edit')
  } finally { mock.timers.reset() }
})
