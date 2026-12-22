// 一句话生成整套 on an upright stage: what the image model is asked for (src/kitPrompt.ts) and where the six scenes put
// things (src/kitUpright.ts) — clear of what a phone's app covers, no face under anything, for one to three people and
// for nobody.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CharacterItem, Item, Project, Scene, SubtitleItem } from '../src/scene'
import { pastelTheme, PEOPLE, type Theme } from '../src/kitTheme'
import { setPrompt, waitPrompt } from '../src/kitPrompt'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem: () => {} } })
Object.assign(globalThis, { location: { search: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost' }, BroadcastChannel: undefined, window: globalThis, addEventListener: () => {}, document: { activeElement: null, documentElement: {} }, HTMLElement: class {} })
const { deskBox, gameBar, gameBox, gameDesk } = await import('../src/kitPictures'), { assembleKit, sittingItems, stickerItems } = await import('../src/kitAssemble')

const W = 1080, H = 1920, TOP = H * .1, LOW = H * .785
const WORDS = { start: '马上开播', startSub: '先去倒杯水吧', break: '休息一下', breakSub: '马上回来', end: '今天就到这里', endSub: '下次见', thanks: '谢谢 {name}！', done: '开始啦！', game: '今天边玩边聊', cover: '一起来玩' }
const base = pastelTheme(WORDS)
const character = (id: string, x: number, more: Partial<CharacterItem> = {}) => ({ id, kind: 'character', name: id, x, y: 700, w: 800, h: 1200, lines: 'ai', tuning: { view: { x: 0, y: 0, zoom: 1 } }, ...more } as CharacterItem)
const bubble = (of: string) => ({ id: `b-${of}`, kind: 'subtitle', of, style: 'bubble', size: 34, showName: false, typewriter: true, linger: 2.5, x: 0, y: 600, w: 700, h: 200 } as SubtitleItem)
const stage = (items: Item[], more: Partial<Scene> = {}): Scene => ({ id: 's1', name: 'Mine', width: W, height: H, background: '#fff', items, topic: 'x', talk: {} as Scene['talk'], guides: false, mask: false, crop: false, ...more })
const pic = (key: string, w = 300, h = 200) => ({ key, url: `blob:${key}`, w, h })
const pics = { set: pic('set', 864, 1536), wait: pic('wait', 864, 1536), desk: pic('desk'), stickers: [pic('a'), pic('b', 200, 300), pic('c'), pic('d'), pic('e'), pic('f')], gifts: [pic('g1'), pic('g2'), pic('g3')], game: pic('game', W, H), gameDesk: pic('gameDesk'), strip: pic('strip'), things: [] as ReturnType<typeof pic>[], sill: [] as ReturnType<typeof pic>[], frame: pic('frame'), bar: pic('bar') }
let n = 0
const make = { names: { chat: '闲聊', game: '游戏', wall: '墙', frame: '游戏框', bar: '字条', thing: (i: number) => `摆设 ${i}`, start: '马上开播', break: '休息', end: '下播', cover: '封面', strip: '花边条', desk: '桌子', sticker: (i: number) => `贴纸 ${i}` }, background: (url: string) => `url("${url}")`, game: 'transparent', uid: () => `n${++n}` }
const project = (s: Scene): Project => ({ active: s.id, scenes: [s] }), made = (items: Item[], theme: Theme = base) => { const s = stage(items); return assembleKit(project(s), s, theme, pics, make) }

type Box = { x: number; y: number; w: number; h: number }
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = (b: Box) => b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H
/** hair to chin of a half-length one */
const face = (c: Box): Box => ({ x: c.x + c.w * .25, y: c.y + c.h * .04, w: c.w * .5, h: c.h * .32 })
/** without the hair at its sides, where three stand close */
const thin = (f: Box): Box => ({ ...f, x: f.x + f.w * .2, w: f.w * .6 })
const cast = (s: Scene) => s.items.filter((i): i is CharacterItem => i.kind === 'character' && !i.hidden), widget = (s: Scene, type: string) => s.items.find((i) => i.kind === 'widget' && i.type === type)!
const image = (s: Scene, name: string) => s.items.find((i) => i.kind === 'image' && i.name === name)!

test('an upright backdrop and quiet picture are asked for upright: the wall over the things, the title\'s part above', () => {
  const set = setPrompt(base, undefined, true), wait = waitPrompt(base, true, undefined, true)
  assert.match(set, /^A backdrop for a live stream, tall 9:16: a small bedroom/); assert.match(set, /top third, from side to side, is plain bare wall/); assert.match(set, /left and the middle hold only bare wall, skirting board and floor/); assert.match(set, /all on the right, one lived-in corner/)
  assert.match(wait, /^The attached picture[^]*tall 9:16/); assert.match(wait, /two thirds of the height, from the left edge to the right edge, it stays plain and empty/); assert.match(waitPrompt(base, false, undefined, true), /It is in this place: a small bedroom/)
  for (const p of [set, wait]) { PEOPLE.lastIndex = 0; assert.doesNotMatch(p, PEOPLE); assert.doesNotMatch(p, /16:9/); assert.match(p, /No writing\.$/) }
  const long: Theme = { ...base, place: 'p'.repeat(240), waitView: 'w'.repeat(200) }
  for (const p of [setPrompt(long, 1000, true), waitPrompt(long, false, 1000, true)]) { assert.ok(p.length <= 1000, String(p.length)); assert.match(p, /No writing\.$/); }
  assert.match(setPrompt(long, 1000, true), /p{100}/, 'the place is still told')
})

test('six upright scenes, the ones there untouched; only wall, floor and desk where a phone\'s app covers the picture', () => {
  const s = stage([character('c1', 140), bubble('c1')]), p = project(s), before = JSON.stringify(p), all = assembleKit(p, s, base, pics, make)
  assert.equal(JSON.stringify(p), before)
  assert.deepEqual(all.map((x) => [x.name, x.width, x.height, x.backgroundAsset]), [['闲聊', W, H, 'set'], ['游戏', W, H, undefined], ['马上开播', W, H, 'wait'], ['休息', W, H, 'wait'], ['下播', W, H, 'wait'], ['封面', W, H, 'set']])
  assert.ok(all.every((x) => x.wipe?.stickers.length === 3), 'the curtain on all of them')
  for (const x of all) for (const i of x.items) {
    if (i.kind === 'character') continue
    assert.ok(inside(i), `${x.name}: ${i.kind} inside`)
    // the cover is a picture, seen by itself: no app over it
    if (x.name === '封面') continue
    if (i.kind === 'widget' || i.kind === 'text' || i.kind === 'subtitle') assert.ok(i.y >= TOP && i.y + i.h <= LOW, `${x.name}: ${i.kind} ${i.y}–${i.y + i.h}`)
  }
  const ids = all.flatMap((x) => x.items.filter((i) => i.kind !== 'character').map((i) => i.id)); assert.equal(new Set(ids).size, ids.length)
})

test('one, two or three: every face free, inside the picture and in its upper half, each low part behind the desk', () => {
  for (const many of [1, 2, 3]) {
    const people = [...Array(many)].flatMap((_, i) => [character(`c${i}`, 100 * i), bubble(`c${i}`)]), [chat, game] = made(people)
    for (const [s, at] of [[chat, 'chat'], [game, 'game']] as const) {
      const c = cast(s), desk = image(s, '桌子'), say = `${at}, ${many}`
      assert.equal(c.length, many)
      for (const [i, one] of c.entries()) {
        const f = face(one)
        assert.ok(one.x >= -1 && one.x + one.w <= W + 1 && one.y >= 0, `${say}: across`); assert.ok(f.y >= TOP && f.y + f.h <= LOW, say)
        for (const over of [widget(s, 'chat'), widget(s, 'alert'), desk, ...s.items.filter((x) => x.kind === 'image' && !x.hidden && x.name.startsWith('贴纸'))]) assert.ok(!meet(f, over), `${say}: a face under ${over.kind}`)
        for (const other of c.slice(i + 1)) assert.ok(!meet(many === 3 ? thin(f) : f, many === 3 ? thin(face(other)) : face(other)), `${say}: faces apart`)
        // cut off behind the cloth of the desk (narrower than its top); of three, the one behind ends behind the others
        if (at === 'chat' && many === 3 && !i) { const r = c.find((x) => x.id === 'c2')!, box = widget(s, 'chat'); assert.ok(one.id === 'c1' && one.y + one.h > box.y + 60 && one.x > box.x && r.x + r.w * .15 < box.x + box.w && r.x + r.w > one.x + one.w && one.y < r.y, say); continue }
        assert.ok(Math.abs((one.y + one.h - desk.y) / one.h - .27) < .01 && one.x >= desk.x + 30 && one.x + one.w <= desk.x + desk.w - 30, `${say}: cut off behind the desk`)
      }
      // a bubble over each head and under the thanks; those of several clear of each other
      const said = s.items.filter((i) => i.kind === 'subtitle'); assert.equal(said.length, many)
      for (const [i, b] of said.entries()) {
        const one = c.find((x) => x.id === b.of)!
        assert.ok(b.y + b.h <= one.y + one.h * .11 && b.size >= 32 && inside(b), `${say}: bubble`); for (const other of said.slice(i + 1)) assert.ok(!meet({ ...b, h: b.h - 2 }, other), `${say}: bubbles apart`)
        if (at === 'chat') assert.ok(b.y >= widget(s, 'alert').y + widget(s, 'alert').h - H * .01, `${say}: under the thanks`)
      }
    }
    const top = face(cast(chat)[0]); assert.ok(top.y >= H * .24 && top.y + top.h <= H * .56, `${many}: ${top.y / H}–${(top.y + top.h) / H}`)
    if (many === 1) assert.ok(top.y + top.h <= H * .5 && Math.abs(top.x + top.w / 2 - W / 2) <= 1, 'one alone: in the middle, its face above the half')
  }
  // in the order they stood across the stage, whatever order they are drawn in; a wide one is made to fit
  const [chat] = made([character('right', 500), character('left', 0)]); assert.ok(cast(chat).find((c) => c.id === 'left')!.x < cast(chat).find((c) => c.id === 'right')!.x)
  const broad = cast(made([character('c', 0, { w: 1600, h: 1200 })])[0])[0]; assert.ok(broad.w <= W && Math.abs(broad.w / broad.h - 4 / 3) < .01)
  // one line for everyone is over the middle of them
  const all = made([character('a', 0), character('b', 300), { ...bubble('all') }])[0].items.at(-1)!; assert.ok(all.kind === 'subtitle' && Math.abs(all.x + all.w / 2 - W / 2) <= 1)
})

test('nobody on the stage, or one switched off: the same scenes, nobody put in', () => {
  for (const items of [[], [character('c1', 0, { hidden: true }), bubble('c1')]]) {
    const all = made(items)
    assert.equal(all.length, 6); assert.ok(all.every((s) => !cast(s).length))
    for (const i of all.flatMap((s) => s.items)) assert.ok([i.x, i.y, i.w, i.h].every(Number.isFinite) && i.w > 0 && i.h > 0, `${i.kind} ${JSON.stringify([i.x, i.y, i.w, i.h])}`)
  }
})

test('the chat upright: the thanks over the head, the chat over the desk\'s left end, two stickers standing beside it', () => {
  const [chat] = made([character('c1', 140), bubble('c1')]), box = widget(chat, 'chat'), alert = widget(chat, 'alert'), c = cast(chat)[0], desk = image(chat, '桌子')
  assert.deepEqual(chat.items.map((i) => i.kind === 'widget' ? i.type : i.kind), ['character', 'image', ...Array(6).fill('image'), 'chat', 'alert', 'subtitle'])
  assert.ok(alert.y + alert.h <= c.y && alert.h >= H * .1 && alert.kind === 'widget' && alert.type === 'alert' && alert.art?.length === 3); assert.ok(box.x < W * .1 && box.x + box.w < W * .65 && box.y > c.y + c.h * .36 && box.y < desk.y && box.y + box.h > desk.y)
  assert.ok(Math.abs(desk.y - H * .72) <= 1 && desk.w > W * .95 && inside(desk) && desk.y + desk.h === H)
  const [one, two, ...rest] = stickerItems(pics.stickers, W, H, make); assert.ok(rest.every((r) => r.hidden && inside(r)))
  for (const s of [one, two]) assert.ok(!s.hidden && inside(s) && !meet(s, box) && Math.abs(s.y + s.h - desk.y - 16) <= 2, 'on the desk top')
  assert.ok(!meet(one, two))
})

test('the game upright: a 16:9 hole nearly as wide as the stage, the day\'s line right under it, the chat left and the cast right', () => {
  const [, game] = made([character('c1', 140), bubble('c1')]), box = gameBox(W, H), bar = gameBar(W, H), chat = widget(game, 'chat'), alert = widget(game, 'alert'), c = cast(game)[0], desk = image(game, '桌子'), frame = game.items[0]
  assert.ok(Math.abs(box.w / box.h - 16 / 9) < .01 && box.w >= W * .88 && box.x >= 0 && box.y >= TOP, `${JSON.stringify(box)}`)
  assert.ok(bar.y > box.y + box.h && bar.y - box.y - box.h < H * .05 && inside(bar)); assert.ok(chat.y >= bar.y + bar.h && c.y >= bar.y + bar.h && chat.x + chat.w <= c.x + c.w * .1)
  assert.ok(frame.kind === 'image' && frame.locked && frame.w === W && frame.h === H); assert.equal(game.background, 'transparent')
  assert.ok(meet(alert, box) && alert.x >= box.x && alert.x + alert.w <= box.x + box.w && alert.y + alert.h < box.y + box.h / 2)
  const little = deskBox(W, H, gameDesk(W, H)); assert.deepEqual([desk.x, desk.y, desk.w, desk.h], [little.x, little.y, little.w, little.h]); assert.ok(inside(desk) && desk.x > chat.x + chat.w)
  for (const [i, s] of sittingItems(pics.stickers, W, H, make).entries()) assert.ok(inside(s) && s.y < box.y + box.h + 40 && s.y + s.h > bar.y && s.y + s.h < bar.y + bar.h / 2 && (i ? s.x > W / 2 : s.x < W / 2), 'on the bar\'s ends')
  const line = (words: string) => made([], { ...base, words: { ...WORDS, game: words } })[1].items.find((i) => i.kind === 'text')!
  for (const words of [WORDS.game, '今'.repeat(32)]) { const t = line(words); assert.ok(t.kind === 'text' && t.size * [...words].length <= t.w && t.x > bar.x && t.x + t.w < bar.x + bar.w && t.y > bar.y && t.y + t.h < bar.y + bar.h, words) }
})

test('the quiet screens upright: title, countdown and line one under another, a long one smaller', () => {
  const words = { ...WORDS, start: '今'.repeat(16), startSub: 'a longer line in English, 32 chr' }
  for (const theme of [base, { ...base, words }]) for (const s of made([character('c1', 0)], theme).slice(2, 5)) {
    const shown = s.items.filter((i) => i.kind !== 'character' && !i.hidden); assert.ok(!cast(s).length)
    assert.equal(shown.length, s.name === '马上开播' ? 3 : 2)
    for (const [i, b] of shown.entries()) { assert.ok(b.x >= W * .05 && b.x + b.w <= W * .95 && b.y >= H * .2 && b.y + b.h <= H * .6, s.name); if (i) assert.ok(b.y >= shown[i - 1].y + shown[i - 1].h, 'under the one before') }
    for (const t of shown) if (t.kind === 'text') assert.ok([...t.text].reduce((w, ch) => w + (ch > '\u2e7f' ? 1 : .62), 0) * t.size <= t.w, 'on one line')
  }
})
