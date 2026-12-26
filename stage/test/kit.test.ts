// 一句话生成整套: the plan read from a model's answer (src/kitTheme.ts), what the image model is asked for
// (src/kitPrompt.ts), the sticker sheet cut apart (src/kitPictures.ts) and the scenes put together (src/kitAssemble.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inHole, openPath, readHole } from '../src/hole'
import { kitLook, PASTEL, pastelTheme, PEOPLE, quiet, readTheme, themePrompt, type Theme } from '../src/kitTheme'
import { barePrompt, emptyPrompt, giftPrompt, setPrompt, sillPrompt, stickerPrompt, thingsPrompt, waitPrompt } from '../src/kitPrompt'
import { contrast, LOOKS } from '../src/widgets'
import type { CharacterItem, SubtitleItem, Project, Scene } from '../src/scene'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
Object.assign(globalThis, { location: { search: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost' }, BroadcastChannel: undefined, window: globalThis, addEventListener: () => {}, document: { activeElement: null, documentElement: {} }, HTMLElement: class {} })
const { areStickers, cleared, isHazy, deskBox, gameBar, gameBox, GAME_DESK, pieces } = await import('../src/kitPictures'), { assembleKit } = await import('../src/kitAssemble'), { titleLines } = await import('../src/kitCover')

const WORDS = { start: '马上开播', startSub: '先去倒杯水吧', break: '休息一下', breakSub: '马上回来', end: '今天就到这里', endSub: '下次见', thanks: '谢谢 {name}！', done: '开始啦！', game: '今天边玩边聊', cover: '一起来玩' }
const base = pastelTheme(WORDS)

test('a plan is read from the answer; what is missing or off is the pastel set\'s, and its words are readable', () => {
  assert.equal(readTheme('no plan here', base), null); assert.equal(readTheme('[1, 2]', base), null)
  const answer = 'Sure! {"place":"a quiet library at night, tall shelves and a reading lamp","waitView":"a window seat with a cushion","palette":{"wall":"#203040","paper":"#2a2a2a","line":"#88aacc","fill1":"red","fill2":"#AABBCC","ink":"#333333","accent":"#3a3a3a"},"stickers":["a stack of old books","a sleeping girl","an inkwell",7],"words":{"start":"开播啦","thanks":"谢谢","end":"' + '再见'.repeat(30) + '"}} hope it helps'
  const t = readTheme(answer, base)!
  assert.equal(t.place, 'a quiet library at night, tall shelves and a reading lamp')
  assert.deepEqual([t.palette.wall, t.palette.fill1, t.palette.fill2], ['#203040', PASTEL.fill1, '#aabbcc'])
  assert.ok(contrast(t.palette.ink, t.palette.paper) >= 4.5 && contrast(t.palette.accent, t.palette.paper) >= 3, 'words too close to the paper are darkened')
  assert.deepEqual(t.stickers, ['a stack of old books', 'an inkwell'], 'one with someone in it is left out')
  assert.equal(t.words.start, '开播啦'); assert.equal(t.words.thanks, WORDS.thanks, 'thanks without the name'); assert.equal(t.words.breakSub, WORDS.breakSub)
  assert.equal([...t.words.end].length, 16, 'a title kept short')
  assert.equal(readTheme('{"place":"a girl\'s bedroom with a bed"}', base)!.place, 'a bedroom with a bed', 'nobody is written into the place')
  assert.deepEqual(readTheme('{"stickers":[]}', base)!.stickers, base.stickers)
  // the line under the game: the model's, cut to a line's length; none, or not words, the fallback's
  assert.equal(t.words.game, WORDS.game, 'none given')
  assert.equal(readTheme('{"words":{"game":"今天打到第三关就睡觉"}}', base)!.words.game, '今天打到第三关就睡觉')
  assert.equal([...readTheme('{"words":{"game":"' + '玩'.repeat(50) + '"}}', base)!.words.game].length, 32, 'as long as the other lines')
  assert.equal(readTheme('{"words":{"game":7}}', base)!.words.game, WORDS.game)
  // the cover's title, none in an answer from before there was one
  assert.deepEqual([t.words.cover, readTheme('{"words":{"cover":"今晚打游戏"}}', base)!.words.cover], [WORDS.cover, '今晚打游戏'])
})

test('the three gifts keep their places: one that is off is the pastel set\'s of the same size', () => {
  const read = (gifts: unknown) => readTheme(JSON.stringify({ place: 'a room', gifts }), base)!.gifts
  assert.deepEqual(read(['a paper boat', 'a chest with a ribbon', 'a brass key']), ['a paper boat', 'a chest with a ribbon', 'a brass key'])
  assert.deepEqual(read(['a paper boat', 'a girl with a present', 7]), ['a paper boat', base.gifts[1], base.gifts[2]], 'one with someone in it isn\'t moved up')
  for (const none of [undefined, 'a boat', [], {}]) assert.deepEqual(read(none), base.gifts)
  assert.equal(base.gifts.length, 3); assert.equal(read(['b'.repeat(200)])[0].length, 60); assert.equal(read(['1', '2', '3', '4']).length, 3)
})

test('the plan is asked for as data, its words short in the streamer\'s language', () => {
  const p = themePrompt('Simplified Chinese')
  assert.match(p, /words, in Simplified Chinese/); assert.match(p, /Titles at most 8 characters in Chinese or Japanese/); assert.match(p, /containing \{name\}/); assert.match(p, /no people, characters/)
  assert.match(p, /"gifts":\["","",""\]/); assert.match(p, /"game":"","cover":""/); assert.match(p, /game is the line on the bar under the game/)
})

test('the pastel look is the 粉彩 look, and a set\'s look is scalloped and readable', () => {
  assert.deepEqual(kitLook(PASTEL), LOOKS.find((l) => l.id === 'pastel')!.look)
  const dark = kitLook({ ...PASTEL, paper: '#111111', ink: '#222222' })
  assert.equal(dark.frame, 'scallop'); assert.ok(contrast(dark.ink, dark.bg) >= 4.5)
})

test('what the image model is told: the drawing as numbers, the empty parts as what is there, nobody in it', () => {
  const set = setPrompt(base), wait = waitPrompt(base, true), sheet = stickerPrompt(base, true), gifts = giftPrompt(base, true)
  assert.match(set, /^A backdrop for a live stream, 16:9: a small bedroom/)
  assert.match(set, /left third, from top to bottom, is plain bare wall/); assert.match(set, /middle holds only bare wall, skirting board and floor/); assert.match(set, /right third, one lived-in corner/)
  assert.match(set, /Line: [a-z ]+ #8a5fab, never darker\. Outer contours 2\.5 px, inner lines 1 px/); assert.match(set, /even overcast day, no source in the picture/)
  assert.match(set, /Colour by area: .*#f3eefa 45 %, .*#fcfafe 20 %, .*#d1bce9 25 %, .*#fcdbef 10 %/); assert.match(set, /No writing\.$/)
  assert.doesNotMatch(set, /attached/)
  for (const p of [wait, sheet, gifts]) assert.match(p, /^The attached picture is one finished screen of a set[^]*by the same hand on the same day/)
  assert.match(wait, /Across the middle, from the left edge to the right edge, it stays plain/); assert.match(wait, /Small things only along the bottom and at the far left and far right/)
  assert.match(waitPrompt(base, false), /It is in this place: a small bedroom/); assert.doesNotMatch(waitPrompt(base, false), /attached/)
  assert.match(sheet, /six small separate things, two rows of three/); assert.match(sheet, /1 a stack of two books[^]*6 an envelope/); assert.match(sheet, /transparent background[^]*no cast shadow, no white rim/)
  assert.match(gifts, /three small separate things in one row across the middle/); assert.match(gifts, /1 a small envelope[^]*2 a round-lidded present box[^]*3 an old-fashioned key/); assert.match(gifts, /transparent background[^]*no cast shadow, no white rim/)
  for (const p of [sheet, gifts]) assert.doesNotMatch(p, /Colour by area/)
  for (const p of [set, wait, sheet, gifts, waitPrompt(base, false), stickerPrompt(base, false), giftPrompt(base, false)]) { PEOPLE.lastIndex = 0; assert.doesNotMatch(p, PEOPLE); assert.doesNotMatch(p, /cosy|cozy|warm glow|glowing|lamp|viewer/i) }
  // a service that takes 1000 characters: the short style, whole
  const long: Theme = { ...base, place: 'p'.repeat(240), waitView: 'w'.repeat(200) }
  for (const p of [setPrompt(long, 1000), waitPrompt(long, false, 1000), giftPrompt(long, false, 1000)]) { assert.ok(p.length <= 1000, String(p.length)); assert.match(p, /No writing\.$/) }
})

test('a sheet cut into its stickers: in reading order, specks left out, near parts as one, insides solid', () => {
  const w = 120, h = 80, data = new Uint8ClampedArray(w * h * 4)
  const paint = (x0: number, y0: number, pw: number, ph: number, a = 255) => { for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) { const i = (y * w + x) * 4; data[i] = 200; data[i + 1] = 100; data[i + 2] = 50; data[i + 3] = a } }
  paint(70, 8, 30, 20)          // top right
  paint(8, 10, 24, 24, 120)     // top left, half see-through inside
  paint(8, 50, 20, 20); paint(30, 52, 6, 6)  // bottom left, and a part of it just beside
  paint(60, 60, 2, 2)           // a speck
  paint(90, 50, 20, 22); paint(95, 45, 4, 4, 10)  // bottom right, and what is clear enough to be nothing
  const found = pieces(data, w, h, { least: 20, gap: 3 })
  assert.deepEqual(found.map((p) => [p.x, p.y, p.w, p.h]), [[6, 8, 28, 28], [68, 6, 34, 24], [6, 48, 32, 24], [88, 48, 24, 26]])
  const at = (p: typeof found[number], x: number, y: number) => p.data[((y - p.y) * p.w + (x - p.x)) * 4 + 3]
  assert.equal(at(found[0], 20, 20), 255, 'its inside made solid'); assert.equal(at(found[0], 8, 20), 120, 'its edge kept soft')
  assert.equal(at(found[0], 6, 8), 0, 'the margin clear')
  assert.equal(pieces(data, w, h, { least: 20, gap: 3, most: 2 }).length, 2)
  // a faint shadow under one is left as faint as it is, not made a black patch
  paint(8, 34, 24, 6, 60)
  const shaded = pieces(data, w, h, { least: 20, gap: 3 })[0]; assert.deepEqual([at(shaded, 20, 37), at(shaded, 20, 20)], [60, 255])
})

test('a sheet of things each in its place: one that came apart is one, not two and another lost; a haze is taken off', () => {
  const w = 120, h = 80, data = new Uint8ClampedArray(w * h * 4).fill(0)
  const paint = (x0: number, y0: number, pw: number, ph: number, a = 255) => { for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) data[(y * w + x) * 4 + 3] = a }
  paint(8, 6, 24, 24); paint(48, 6, 24, 24); paint(88, 6, 24, 24)
  paint(6, 46, 12, 26); paint(26, 46, 10, 26)   // one, in two
  paint(48, 46, 24, 26); paint(92, 56, 12, 12)  // the last the smallest
  const cut = (more: object) => pieces(data, w, h, { least: 20, gap: 3, most: 6, ...more }).map((p) => [p.x, p.w])
  assert.deepEqual(cut({ grid: [3, 2] }), [[6, 28], [46, 28], [86, 28], [4, 34], [46, 28], [90, 16]])
  assert.equal(cut({}).filter(([x]) => x === 90).length, 0, 'as it was: the smallest gone')
  // what is strung up is low and hangs at the very top of its place: still the third, not a row of its own
  data.fill(0); paint(8, 10, 24, 28); paint(48, 10, 24, 28); paint(88, 1, 24, 6); paint(8, 46, 24, 26); paint(48, 46, 24, 26); paint(88, 46, 24, 26)
  assert.deepEqual(cut({ grid: [3, 2] }).map(([x]) => x), [6, 46, 86, 6, 46, 86]); assert.deepEqual(cut({}).slice(0, 1).map(([x]) => x), [86])
  const pixels = new Uint8ClampedArray([0, 30, 64, 137, 210, 255].flatMap((a) => [9, 9, 9, a])); cleared(pixels)
  assert.deepEqual([...pixels].filter((_, i) => i % 4 === 3), [0, 0, 0, 128, 255, 255]); assert.equal(pixels[0], 9)
})

test('what is no sheet of stickers: nothing on it, nothing see-through, or one thing over most of it', () => {
  const w = 120, h = 80, sheet = (a: number, ...boxes: number[][]) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 3; i < d.length; i += 4) d[i] = a; for (const [x0, y0, pw, ph] of boxes) for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) d[(y * w + x) * 4 + 3] = 255; return d }
  const good = (d: Uint8ClampedArray, asked = 6) => areStickers(pieces(d, w, h), d, w, h, asked)
  assert.equal(good(sheet(0, [10, 10, 20, 20], [70, 40, 20, 20])), true)
  assert.equal(good(sheet(0)), false, 'empty'); assert.equal(good(sheet(255)), false, 'painted all over'); assert.equal(good(sheet(255), 1), false)
  const big = sheet(0, [5, 5, 100, 70]); assert.equal(good(big), false, 'run together'); assert.equal(good(big, 1), true, 'one thing was asked for, and it is big')
})

const character = (id: string, x: number): CharacterItem => ({ id, kind: 'character', name: id, x, y: 240, w: 560, h: 840, lines: 'ai', tuning: { view: { x: 0, y: 0, zoom: 1 } } } as CharacterItem)
const scene: Scene = { id: 's1', name: 'Mine', width: 1920, height: 1080, background: '#fff', items: [character('c1', 680), { id: 'b1', kind: 'subtitle', of: 'c1', style: 'bubble', size: 34, showName: false, typewriter: true, linger: 2.5, x: 600, y: 100, w: 600, h: 160 }, { id: 't1', kind: 'text', text: 'old', size: 20, color: '#000', bg: 'transparent', x: 0, y: 0, w: 10, h: 10 }], topic: 'x', talk: {} as Scene['talk'], guides: false, mask: false, crop: false }
const pic = (key: string, w = 300, h = 200) => ({ key, url: `blob:${key}`, w, h })
const pics = { set: pic('set', 1536, 864), wait: pic('wait', 1536, 864), desk: pic('desk', 800, 151), stickers: [pic('a'), pic('b'), pic('c'), pic('d')], gifts: [pic('g1'), pic('g2'), pic('g3')], game: pic('game', 1920, 1080), gameDesk: pic('gameDesk', 435, 81), strip: pic('strip', 756, 135), things: [] as ReturnType<typeof pic>[], sill: [] as ReturnType<typeof pic>[], frame: pic('frame', 1410, 810), bar: pic('bar', 1344, 103) }
let n = 0
const make = { names: { chat: '闲聊', game: '游戏', wall: '墙', frame: '游戏框', bar: '字条', thing: (i: number) => `摆设 ${i}`, start: '马上开播', break: '休息', end: '下播', cover: '封面', strip: '花边条', desk: '桌子', sticker: (i: number) => `贴纸 ${i}` }, background: (url: string) => `url("${url}")`, game: 'transparent', uid: () => `n${++n}` }

test('the set put together: six scenes, the ones there untouched', () => {
  const project: Project = { active: 's1', scenes: [scene, { ...scene, id: 's0', items: [] }] }, before = JSON.stringify(project)
  const next = assembleKit(project, scene, base, pics, make)
  assert.equal(JSON.stringify(project), before); assert.equal(next.length, 6)
  const [chat, , start, rest, end] = next
  assert.deepEqual(next.map((s) => [s.name, s.backgroundAsset]), [['闲聊', 'set'], ['游戏', undefined], ['马上开播', 'wait'], ['休息', 'wait'], ['下播', 'wait'], ['封面', 'set']])
  const { wall, paper, line, fill1, fill2 } = PASTEL; for (const s of next) assert.deepEqual(s.wipe, { wall, paper, line, fill1, fill2, stickers: ['a', 'b', 'c'].map((key) => ({ key, url: `blob:${key}` })) }, 'each behind the same curtain')
  // the chat: the cast a little lower, the desk in front of it, the overlays, two stickers out and two hidden, the subtitle new
  assert.deepEqual(chat.items.map((i) => i.kind === 'widget' ? i.type : i.kind), ['character', 'image', 'image', 'image', 'image', 'image', 'chat', 'alert', 'subtitle'])
  assert.deepEqual(chat.items[0], { ...scene.items[0], y: 305 }, 'it stood on the bottom edge: lower, its sleeves behind the desk')
  const sub = chat.items.at(-1)!; assert.ok(sub.kind === 'subtitle' && sub.of === 'c1' && sub.id !== 'b1' && sub.y === 165, 'its bubble with it')
  const floating = assembleKit(project, { ...scene, items: scene.items.map((i) => i.kind === 'character' ? { ...i, y: 100 } : i.kind === 'subtitle' ? { ...i, of: 'all' } : i) }, base, pics, make)[0]
  assert.deepEqual([floating.items[0].y, floating.items.at(-1)!.y], [100, 100], 'one put elsewhere stays, and the caption of everyone')
  const desk = chat.items[1]; assert.ok(desk.kind === 'image' && desk.asset === 'desk' && desk.name === '桌子' && Math.abs(desk.y - 1080 * .86) < 1 && Math.abs(desk.x + desk.w / 2 - 960) < 2)
  assert.deepEqual(chat.items.slice(2, 6).map((i) => !!i.hidden), [false, false, true, true]); assert.deepEqual(chat.items.slice(2, 6).map((i) => i.kind === 'image' && i.name), ['贴纸 1', '贴纸 2', '贴纸 3', '贴纸 4'])
  const [box, alert] = chat.items.filter((i) => i.kind === 'widget')
  assert.ok(box.kind === 'widget' && box.look.frame === 'scallop' && box.x === Math.round(1920 * .055) && box.y === Math.round(1080 * .2) && box.w === Math.round(1920 * .23))
  assert.ok(alert.kind === 'widget' && alert.type === 'alert' && alert.words === WORDS.thanks && alert.y + alert.h <= 305, 'the thanks clear of the head')
  // the quiet screens: the cast off, the title outlined, the line under it on paper, the countdown before the start only
  for (const s of [start, rest, end]) assert.ok(s.items.filter((i) => i.kind === 'character').every((c) => c.hidden && c.id === 'c1'))
  const texts = (s: Scene) => s.items.flatMap((i) => i.kind === 'text' ? [i.text] : [])
  assert.deepEqual([texts(start), texts(rest), texts(end)], [['马上开播', '先去倒杯水吧'], ['休息一下', '马上回来'], ['今天就到这里', '下次见']])
  const countdown = start.items.find((i) => i.kind === 'widget'); assert.ok(countdown?.kind === 'widget' && countdown.type === 'countdown' && countdown.title === '' && countdown.done === WORDS.done && countdown.look.frame === 'scallop')
  assert.ok(![rest, end].some((s) => s.items.some((i) => i.kind === 'widget')))
  for (const s of [start, rest, end]) assert.deepEqual(s.items.flatMap((i) => i.kind === 'text' ? [[i.font, i.color, i.bg, i.edge]] : []), [['round', PASTEL.paper, 'transparent', PASTEL.line], ['round', PASTEL.ink, PASTEL.paper, undefined]])
  const long = assembleKit(project, scene, { ...base, words: { ...WORDS, end: '今'.repeat(16) } }, pics, make)[4].items.find((i) => i.kind === 'text'); assert.ok(long?.kind === 'text' && long.size * 16 <= long.w, 'a long title on one line')
  const ids = next.flatMap((s) => s.items.filter((i) => i.kind !== 'character').map((i) => i.id)); assert.equal(new Set(ids).size, ids.length, 'every new item has its own id')
})

test('the gifts\' pictures go into both gift alerts; a set without them has alerts with words only', () => {
  const project: Project = { active: 's1', scenes: [scene] }, arts = (gifts: typeof pics.gifts) => assembleKit(project, scene, base, { ...pics, gifts }, make).flatMap((s) => s.items.flatMap((i) => i.kind === 'widget' && i.type === 'alert' ? [i.art] : []))
  const art = ['g1', 'g2', 'g3'].map((key) => ({ asset: key, url: `blob:${key}` }))
  assert.deepEqual(arts(pics.gifts), [art, art]); assert.deepEqual(arts([]), [undefined, undefined])
})

test('nothing that can be moved starts under the label that says the host is an AI', () => {
  for (const [W, H] of [[1920, 1080], [1280, 720], [1440, 1080], [1080, 1080], [1080, 1920], [720, 1280]]) {
    const on = { ...scene, width: W, height: H }, short = Math.min(W, H), size = Math.round(short * .026), at = Math.round(short * .022) /* paint.ts aiLabelBox */, right = at + size * 8, bottom = at + size * 1.85
    const made = assembleKit({ active: 's1', scenes: [on] }, on, base, { ...pics, things: six }, make)
    // the quiet screens have no character in sight, so no label
    for (const s of [made[0], made[1], made[5]]) for (const i of s.items) if (i.kind === 'image' && !i.locked && !i.hidden) assert.ok(i.x >= right || i.y >= bottom, `${W}×${H} ${s.name} ${i.name}: ${i.x},${i.y}`)
  }
})

test('the game scene: a 16:9 hole the game shows through, the cast small in the right column behind a desk, the day\'s line on the bar', () => {
  for (const [W, H] of [[1920, 1080], [1280, 720], [1440, 1080], [1080, 1080]]) {
    const box = gameBox(W, H), bar = gameBar(W, H)
    assert.ok(box.x > 0 && box.y > 0 && box.x + box.w < W * .77 && box.y + box.h < bar.y && bar.y + bar.h < H, `${W}×${H} inside`)
    assert.ok(Math.abs(box.w / box.h - 16 / 9) < .01, `${box.w}×${box.h}`)
    const under = H - bar.y - bar.h
    if (W * 9 < H * 16) assert.ok(Math.abs(box.y - under - H * .027) <= 2, 'the frame and its bar together in the middle of the height')
    else assert.ok(Math.abs(box.y - H * .104) <= 1 && under >= H * .025, 'as high as the label over them lets them')
    assert.ok(bar.y - box.y - box.h < H * .08)
  }
  const project: Project = { active: 's1', scenes: [scene] }, before = JSON.stringify(project), W = 1920, H = 1080
  const [chat, game] = assembleKit(project, scene, base, pics, make), box = gameBox(W, H), bar = gameBar(W, H)
  assert.equal(JSON.stringify(project), before)
  assert.equal(game.background, 'transparent'); assert.equal(assembleKit(project, scene, base, pics, { ...make, game: '#00b140' })[1].background, '#00b140', 'green on a web page')
  assert.deepEqual(game.items.map((i) => i.kind === 'widget' ? i.type : i.kind), ['image', 'image', 'image', 'character', 'image', 'image', 'image', 'chat', 'alert', 'text', 'subtitle'])
  const [wall, frame, strip, c, desk, ...rest] = game.items
  assert.ok(wall.kind === 'image' && wall.asset === 'game' && wall.name === '墙' && wall.x === 0 && wall.y === 0 && wall.w === W && wall.h === H && wall.locked && !wall.hole, 'the wall under everything, the stage\'s size, not to be dragged')
  assert.ok(frame.kind === 'image' && frame.asset === 'frame' && frame.name === '游戏框' && !frame.locked && frame.hole && frame.x < box.x && frame.y < box.y && frame.x + frame.w > box.x + box.w && frame.y + frame.h > box.y + box.h, 'the frame by itself, round the game')
  const h = frame.hole; assert.ok(Math.abs(frame.x + h.x * frame.w - box.x) <= 5 && Math.abs(h.w * frame.w - box.w) <= 8 && Math.abs(h.h * frame.h - box.h) <= 8, 'its opening is the game\'s box')
  assert.ok(strip.kind === 'image' && strip.asset === 'bar' && !strip.locked && strip.x === bar.x && strip.y === bar.y && strip.w === bar.w, 'and the bar')
  assert.ok(c.kind === 'character' && Math.abs(c.h - H * .5) <= 1 && Math.abs(c.y + c.h - H * 1.06) <= 1 && Math.abs(c.x + c.w / 2 - W * .885) <= 1 && c.x >= W * .77 && c.x + c.w <= W, 'half the height, a little below the bottom edge, in the right column')
  assert.deepEqual(chat.items[0], { ...scene.items[0], y: 305 }, 'the chat\'s cast as it was')
  const small = deskBox(W, H, GAME_DESK)
  assert.ok(desk.kind === 'image' && desk.asset === 'gameDesk' && desk.name === '桌子' && desk.x === small.x && desk.y === small.y && desk.x <= c.x && desk.x + desk.w >= c.x + c.w && desk.y > c.y, 'the desk in front of the cast, wider than it')
  const [one, two, box2, alert, text, sub] = rest
  for (const [i, s] of [one, two].entries()) assert.ok(s.kind === 'image' && s.name === `贴纸 ${i + 1}` && !s.hidden && s.y < box.y + box.h + 15 && s.y + s.h > bar.y, 'two stickers on the bar, over the frame\'s lower edge')
  assert.ok(one.x < box.x + box.w / 2 && two.x > box.x + box.w / 2, 'one at each corner')
  assert.ok(box2.kind === 'widget' && box2.type === 'chat' && box2.rows === 6 && box2.look.frame === 'scallop' && box2.x === Math.round(W * .775) && box2.y + box2.h <= c.y + c.h * .02, 'the chat above the cast, clear of the heads')
  assert.ok(alert.kind === 'widget' && Math.abs(alert.x + alert.w / 2 - (box.x + box.w / 2)) <= 1 && alert.y > box.y, 'the thanks over the top of the game')
  assert.ok(text.kind === 'text' && text.text === WORDS.game && text.align === 'left' && text.font === 'round' && text.color === PASTEL.ink && text.bg === 'transparent', 'the day\'s line, typed over like any text')
  assert.ok(text.x > bar.x && text.x + text.w < bar.x + bar.w && text.y > bar.y && text.y + text.h < bar.y + bar.h && text.size >= 20, 'inside the bar')
  assert.ok(sub.kind === 'subtitle' && sub.of === 'c1' && sub.id !== 'b1' && sub.x >= 0 && sub.x + sub.w <= W && sub.y < c.y + c.h / 2 && sub.x >= W * .769 && sub.w >= W * .16 && sub.size < 34 && sub.size >= 14, 'its bubble with it, in the column')
  // one wide and low stands on the bar all the same; what everyone says goes with the first of them
  const low = assembleKit(project, { ...scene, items: scene.items.map((i) => i.kind === 'subtitle' ? { ...i, of: 'all' } : i) }, base, { ...pics, stickers: [pic('wide', 300, 60), pic('b')] }, make)[1]
  const wide = low.items[5], all = low.items.at(-1)!; assert.ok(wide.kind === 'image' && Math.abs(wide.y + wide.h - (bar.y + bar.h * .15)) <= 1, 'on the bar\'s upper edge')
  assert.ok(all.kind === 'subtitle' && all.of === 'all' && all.x === sub.x && all.y === sub.y && all.w === sub.w, 'moved as the first one\'s own')
  // several of them, on wide stages and squarer ones: close together in the column, each head and most of each well
  // above the desk, and a bubble wide enough to read
  for (const [W, H] of [[1920, 1080], [1440, 1080], [1080, 1080]]) for (const n of [1, 2, 3]) {
    const many = { ...scene, width: W, height: H, items: [...Array(n)].flatMap((_, i) => [character(`c${i}`, 300 * i), { ...scene.items[1], id: `b${i}`, of: `c${i}`, x: 300 * i - 20 } as SubtitleItem]) }
    const g = assembleKit(project, many, base, pics, make)[1], cast = g.items.filter((i) => i.kind === 'character'), top = deskBox(W, H, GAME_DESK).y, at = `${W}×${H}, ${n}`
    assert.equal(cast.length, n)
    for (const p of cast) assert.ok(p.x >= W * .765 && p.x + p.w <= W && Math.abs((top - p.y) / p.h - .73) < .02, at)
    if (W === 1920) assert.ok(cast.every((p) => p.h >= H * .2), `${at}: ${cast[0].h}`)
    for (let i = 1; i < n; i++) assert.ok(cast[i].x > cast[i - 1].x + cast[i - 1].w * .6, `${at}: faces apart`)
    const said = g.items.filter((i) => i.kind === 'subtitle')
    assert.ok(said.length === n && said[0].y + said[0].h > cast[0].y && said[0].y + said[0].h < cast[0].y + cast[0].h * .3, `${at}: over its own head`)
    for (let i = 1; i < n; i++) assert.ok(said[i].y + said[i].h <= said[i - 1].y + 1, `${at}: bubbles clear of each other`)
    for (const s of said) assert.ok(s.x >= W * .765 && s.x + s.w <= W && s.w >= W * .155 && s.y >= 0 && s.y + s.h <= H, `${at}: bubble`)
  }
  // a day's line longer than asked for stays on one line of the bar
  const long = assembleKit(project, scene, { ...base, words: { ...WORDS, game: '今'.repeat(32) } }, pics, make)[1].items.find((i) => i.kind === 'text')
  assert.ok(long?.kind === 'text' && long.size * 32 <= long.w)
})

test('a text keeps its round letters and its edge; one from before has neither, and what is no colour is left out', async () => {
  const { loadable } = await import('../src/scene'), plain = scene.items.find((i) => i.kind === 'text')!
  const read = (more: object) => loadable({ ...scene, talk: undefined, items: [{ ...plain, ...more } as typeof plain] })!.items[0]
  assert.deepEqual(read({}), plain); assert.deepEqual(read({ font: 'round', edge: '#8a5fab' }), { ...plain, font: 'round', edge: '#8a5fab' })
  assert.deepEqual(read({ font: 'x', edge: 'red; background: url(x)' }), plain)
  assert.deepEqual(read({ align: 'left' }), { ...plain, align: 'left' }); assert.deepEqual(read({ align: 'justify' }), plain)
})

test('the cover: big words clear of every face, all of it in the picture, however the stage and however many', () => {
  const words = { ...WORDS, cover: '今晚打游戏', game: '今天打到第三关就睡觉' }, theme = { ...base, words }
  type Box = { x: number; y: number; w: number; h: number }
  const inside = (b: Box, W: number, H: number) => b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H, apart = (a: Box, b: Box) => a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1
  for (const [W, H] of [[1920, 1080], [1080, 1920], [1080, 1080], [1440, 1080]]) for (const n of [0, 1, 2, 3]) {
    const cast = Array.from({ length: n }, (_, i) => character(`c${i}`, i * 100)), from = { ...scene, width: W, height: H, items: [...cast, { ...character('off', 0), hidden: true }, scene.items[1]] }
    const head = { x: .45, y: .22, w: .34 }, s = assembleKit({ active: 's1', scenes: [from] }, from, theme, pics, { ...make, head: () => head }).at(-1)!, at = `${W}×${H}, ${n}`
    const [title, line] = s.items.filter((i) => i.kind === 'text'), pictures = s.items.filter((i) => i.kind === 'image'), shown = s.items.filter((i) => i.kind === 'character' && !i.hidden)
    assert.ok(title.kind === 'text' && title.text.replace('\n', '') === '今晚打游戏' && title.font === 'round' && title.color === PASTEL.paper && title.edge === PASTEL.line && title.bg === 'transparent', at)
    const rows = title.text.split('\n'); assert.ok(rows.length <= 2 && Math.max(...rows.map((r) => r.length)) * title.size <= title.w && rows.length * title.size * 1.2 <= title.h + 1, `${at}: it fits`)
    assert.ok(title.size >= Math.min(W, H) * .13, `${at}: big, ${title.size}`)
    assert.ok(line.kind === 'text' && line.text === words.game && line.size * line.text.length <= line.w * .86)
    for (const i of [title, line, ...pictures]) assert.ok(inside(i, W, H), `${at}: ${i.kind} in the picture`)
    const faces = shown.map((c) => { const w = head.w * c.w; return { x: c.x + head.x * c.w - w / 2, y: c.y + head.y * c.h - w * .6, w, h: w * 1.3 } })
    assert.equal(faces.length, n); for (const [i, f] of faces.entries()) { assert.ok(inside(f, W, H), `${at}: a face in the picture`); for (const o of [title, line, ...pictures, ...faces.slice(i + 1)]) assert.ok(apart(f, o), `${at}: a face clear`) }
    for (const c of shown) assert.ok(c.y + c.h >= H, 'no end of its picture shows')
    assert.deepEqual([s.items.some((i) => i.kind === 'subtitle' || i.kind === 'widget'), s.items.some((i) => i.id === 'off' && i.hidden), pictures.map((i) => i.kind === 'image' && i.asset)], [false, true, ['strip', 'c', 'd']])
  }
  // two lines between words, not in the middle of one; a sign never first; a short one in one line where that is as big
  assert.equal(titleLines('今晚打游戏', 900, 540).text, '今晚\n打游戏'); assert.equal(titleLines('Game night', 900, 540).text, 'Game\nnight'); assert.ok(!/\n[^\p{L}\p{N}]/u.test(titleLines('来玩吧！！', 500, 540).text)); assert.equal(titleLines('歌', 900, 540).text, '歌')
  assert.deepEqual(assembleKit({ active: 's1', scenes: [scene] }, scene, theme, { ...pics, stickers: [] }, make).at(-1)!.items.filter((i) => i.kind === 'image').length, 1, 'without stickers all the same')
})

test('put on the stage in one step: one undo takes all six back', async () => {
  const { store } = await import('../src/scene')
  store.replace({ ...scene, talk: store.get().talk })
  const before = store.project()
  store.addScenes((now, from) => assembleKit(now, from, base, pics, make), true)
  assert.equal(store.project().scenes.length, 7); assert.equal(store.get().name, '闲聊')
  store.undo()
  assert.deepEqual(store.project().scenes.map((s) => s.id), before.scenes.map((s) => s.id)); assert.equal(store.get().id, 's1')
})

test('nobody in the scene being edited: the cast of the nearest one that has somebody, with what it wears', () => {
  const hat = (id: string, of: string) => ({ id, kind: 'image' as const, url: 'blob:hat', name: 'hat', x: 0, y: -200, w: 90, h: 60, attachment: { of, part: 'head' as const, width: 560, mirror: false, anchor: { x: .5, y: .2, rotation: 0, scale: 1 } } })
  const off: Scene = { ...scene, id: 'off', items: [{ ...character('c1', 0), hidden: true }] }, far: Scene = { ...scene, id: 'far', items: [character('c1', 40)] }
  const near: Scene = { ...scene, id: 'near', items: [character('c1', 900), hat('h1', 'c1'), { ...hat('h2', 'c1'), attachment: undefined }, { ...hat('h3', 'c1'), hidden: true }] }
  const [chat, game, ...rest] = assembleKit({ active: 'off', scenes: [far, scene, near, off] }, off, base, pics, make), quiet = rest.slice(0, 3), cover = rest[3]
  assert.equal(chat.items[0].x, 900); assert.equal(assembleKit({ active: 'off', scenes: [off] }, off, base, pics, make)[0].items[0].hidden, true, 'nobody anywhere: nobody')
  const worn = (s: Scene) => s.items.flatMap((i) => i.kind === 'image' && i.attachment ? [i] : [])
  assert.deepEqual(worn(chat).map((i) => [i.attachment!.of, i.x, i.y, !!i.hidden]), [['c1', 0, -200, false], ['c1', 0, -200, true]], 'the hats, not a picture that is just there; one off stays off')
  for (const s of quiet) assert.deepEqual(worn(s).map((i) => i.hidden), [true, true])
  for (const s of [game, cover]) assert.deepEqual(worn(s).map((i) => [i.attachment!.of, i.x, i.y, !!i.hidden]), [['c1', 0, -200, false], ['c1', 0, -200, true]], 'placed by the character, so they follow it as it is made small, or big')
  const ids = [chat, game, ...rest].flatMap(worn).map((i) => i.id); assert.equal(new Set([...ids, 'h1', 'h3']).size, 14, 'copies of their own')
})

test('from a scene of a set, the cast stands as in its chat: not as on its cover or in its game', () => {
  const mine: Scene = { ...scene, id: 'mine', items: [character('c1', 700)] }, set = assembleKit({ active: 'mine', scenes: [mine] }, mine, base, pics, make), scenes = [mine, ...set]
  const placed = (from: Scene, all = scenes) => { const c = assembleKit({ active: from.id, scenes: all }, from, base, pics, make)[0].items[0] as CharacterItem; return [c.x, c.y, c.w, c.h] }, chat = placed(set[0])
  for (const from of set.slice(1)) assert.deepEqual(placed(from), chat, from.name)
  const other = assembleKit({ active: 'mine', scenes: [mine] }, { ...mine, items: [character('c1', 100)] }, { ...base, palette: { ...base.palette, wall: '#123456' } }, pics, make)
  assert.deepEqual(placed(other[5], [...scenes, ...other]), placed(other[0]), 'of its own set')
  // one of the set you changed yourself is as you left it: a copy of the chat, somebody let into the break
  const moved = (s: Scene): Scene => ({ ...s, id: s.id + '-mine', items: s.items.map((i) => i.kind === 'character' ? { ...i, hidden: false, x: 1200 } : i) })
  for (const s of [set[0], set[3]]) assert.equal(placed(moved(s), [...scenes, moved(s)])[0], 1200, s.name)
  assert.deepEqual(placed(set[5], [mine, ...set.slice(1)]).slice(2), [set[5].items[0]].map((c) => [(c as CharacterItem).w, (c as CharacterItem).h])[0], 'its chat gone: as it is')
  assert.deepEqual(placed(mine), placed(mine, [mine]), 'one of your own: as it is')
})

test('new scenes come after the words being typed are in, and may leave the stage where it is', async () => {
  const { store } = await import('../src/scene')
  store.replace({ ...scene, talk: store.get().talk })
  // the text on the stage, being typed into: leaving it puts the words in
  const typing = Object.assign(new HTMLElement(), { isContentEditable: true, blur: () => { Object.assign(document, { activeElement: null }); store.patch('t1', { text: 'typed' }) } })
  Object.assign(document, { activeElement: typing })
  let seen = ''
  const more = store.addScenes((now, from) => { seen = from.items.flatMap((i) => i.kind === 'text' ? [i.text] : []).join(); return assembleKit(now, from, base, pics, make) }, false)
  assert.equal(seen, 'typed'); assert.equal(store.get().id, 's1'); assert.equal(store.project().scenes.length, 7); assert.equal(more.length, 6)
  const text = () => store.project().scenes[0].items.flatMap((i) => i.kind === 'text' ? [i.text] : [])
  assert.deepEqual(text(), ['typed']); store.undo(); assert.equal(store.project().scenes.length, 1); assert.deepEqual(text(), ['typed'], 'one step, the words kept')
  // several pictures into a scene that isn't shown: one step too
  store.addScenes((now, from) => assembleKit(now, from, base, pics, make), false)
  const chat = store.project().scenes[1], picture = (id: string) => ({ id, kind: 'image' as const, url: 'blob:x', name: 'x', x: 0, y: 0, w: 1, h: 1 })
  assert.ok(store.addImage(chat.id, picture('p1'), picture('p2'))); assert.equal(store.project().scenes[1].items.length, chat.items.length + 2)
  store.undo(); assert.equal(store.project().scenes[1].items.length, chat.items.length)
  // into several at once: one step takes them all back; one that isn't there is left out
  const counts = () => store.project().scenes.slice(1, 3).map((s) => s.items.length), before = counts(), game = store.project().scenes[2]
  assert.ok(store.addImages([{ scene: chat.id, items: [picture('p3')] }, { scene: game.id, items: [picture('p4'), picture('p5')] }, { scene: 'gone', items: [picture('p6')] }]))
  assert.deepEqual(counts(), [before[0] + 1, before[1] + 2]); store.undo(); assert.deepEqual(counts(), before)
  // with a change to what is there, in the same step
  const thanks = () => store.project().scenes.slice(1, 3).flatMap((s) => s.items.flatMap((i) => i.kind === 'widget' && i.type === 'alert' ? [i.big] : [])), change = (i: Scene['items'][number]) => i.kind === 'widget' && i.type === 'alert' ? { ...i, big: 50 } : i
  assert.ok(store.addImages([{ scene: chat.id, items: [picture('p8')], change }, { scene: game.id, items: [], change }]))
  assert.deepEqual([thanks(), counts()], [[50, 50], [before[0] + 1, before[1]]]); store.undo(); assert.deepEqual([thanks(), counts()], [[1000, 1000], before])
  assert.equal(store.addImages([{ scene: 'gone', items: [picture('p7')] }]), false)
})

const six = ['window', 'shelf', 'garland', 'bed', 'table', 'basket'].map((key, i) => pic(key, [420, 410, 410, 470, 290, 310][i], [390, 230, 180, 330, 380, 270][i])), five = ['left', 'vase', 'sheep', 'books', 'right'].map((key, i) => pic(key, [210, 180, 410, 240, 210][i], [780, 300, 275, 220, 780][i]))
const assets = (s: Scene, of: string[]) => s.items.flatMap((i) => i.kind === 'image' && of.includes(i.asset ?? '') ? [i.asset] : [])

test('a room of things: each an item of its own, behind the cast, none locked, in the chat and on the cover; the quiet screens have theirs', () => {
  const keys = six.map((p) => p.key), row = five.map((p) => p.key)
  for (const [W, H] of [[1920, 1080], [1080, 1920], [1440, 1080]]) {
    const from: Scene = { ...scene, width: W, height: H }, [chat, game, start, rest, end, cover] = assembleKit({ active: 's1', scenes: [from] }, from, base, { ...pics, things: six, sill: five }, make), at = `${W}×${H}`
    assert.deepEqual(chat.items.slice(0, 6).map((i) => i.kind === 'image' && i.asset), keys, `${at}: at the very back`)
    for (const s of [start, rest, end]) assert.deepEqual([assets(s, row), assets(s, keys)], [row, ['garland']], at)
    assert.deepEqual(assets(game, [...keys, ...row]), []); assert.deepEqual(assets(cover, keys), H > W ? ['garland'] : ['garland', 'shelf', 'basket'], `${at}: a cover has fewer`)
    const all = [chat, start, cover].flatMap((s) => s.items.filter((i) => i.kind === 'image' && [...keys, ...row].includes(i.asset ?? '')))
    for (const i of all) {
      const p = [...six, ...five].find((p) => i.kind === 'image' && p.key === i.asset)!
      assert.ok(!i.locked && Math.abs(i.w / i.h - p.w / p.h) < .02, `${at}: ${p.key} not locked, its own shape`); assert.ok(i.x < W && i.y < H && i.x + i.w > 0 && i.y + i.h > 0 && i.y + i.h <= H, `${at}: ${p.key} on the stage`)
    }
    const box = chat.items.find((i) => i.kind === 'widget' && i.type === 'chat')!, face = chat.items.find((i) => i.kind === 'character')!, shown = chat.items.slice(0, 6).filter((i) => !i.hidden)
    assert.ok(shown.length >= 4, at); for (const i of shown) assert.ok(i.x + i.w <= box.x || i.x >= box.x + box.w || i.y >= box.y + box.h * .9 || i.y + i.h <= box.y, `${at}: not under the viewers' lines`)
    if (W === 1920) for (const i of shown) assert.ok(i.x + i.w < face.x + face.w * .25 || i.x > face.x + face.w * .85, 'nor behind a face')
    const ids = [chat, game, start, rest, end, cover].flatMap((s) => s.items.filter((i) => i.kind !== 'character').map((i) => i.id)); assert.equal(new Set(ids).size, ids.length)
  }
})

test('a frame with an opening: the pictures under it are open there, wherever it is moved, made bigger, turned or mirrored', async () => {
  const picture = (id: string, more: object) => ({ id, kind: 'image' as const, url: 'blob:x', name: id, x: 0, y: 0, w: 400, h: 200, ...more }), hole = { x: .1, y: .1, w: .8, h: .8, r: .02 }
  const box = (path: string) => { const p = [...path.slice(path.indexOf('Z') + 1).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round) }
  const wall = picture('wall', {}), at = (more: object, under: object = {}) => { const w = { ...wall, ...under }, f = picture('f', { x: 100, y: 50, w: 100, h: 50, hole, ...more }); return openPath(w, [w, f]) }
  assert.deepEqual(box(at({})!), [110, 55, 190, 95]); assert.match(at({})!, /^M0 0H400V200H0Z/)
  assert.deepEqual(box(at({ x: 200, y: 0, w: 200, h: 100 })!), [220, 10, 380, 90], 'moved and made bigger')
  assert.deepEqual(box(at({ rotation: Math.PI / 2 })!), [130, 35, 170, 115], 'on its side'); assert.deepEqual(box(at({}, { flip: true })!), [210, 55, 290, 95], 'in a mirrored one'); assert.deepEqual(box(at({}, { x: 50, y: 20 })!), [60, 35, 140, 75], 'in one that is elsewhere')
  assert.equal(at({ hidden: true }), null); assert.equal(at({ hole: undefined }), null); const f = picture('f', { hole }); assert.equal(openPath(wall, [f, wall]), null, 'one over it is whole'); assert.equal(openPath(f, [wall, f]), null)
  // two that lie over each other, and one within another: open in all of both, painted once (even-odd: a point is open
  // when it is in just one of the pieces)
  const within = (path: string, x: number, y: number) => path.slice(path.indexOf('Z') + 1).split('Z').filter(Boolean).filter((one) => {
    const p = [...one.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
    return p.reduce((odd, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !odd : odd }, false)
  }).length
  for (const [one, two] of [[{ x: 100, y: 50 }, { x: 140, y: 70 }], [{ x: 100, y: 50 }, { x: 100, y: 50 }], [{ x: 40, y: 20, w: 300, h: 160 }, { x: 150, y: 80, rotation: .5 }], [{ x: 100, y: 50, hole: { ...hole, r: .4 } }, { x: 140, y: 60, hole: { ...hole, r: .4 } }]] as object[][]) {
    const f = [one, two].map((o, i) => picture('f' + i, { x: 0, y: 0, w: 100, h: 50, hole, ...o })), path = openPath(wall, [wall, ...f])!, alone = f.map((o) => openPath(wall, [wall, o])!)
    for (let x = .37; x < 400; x += 7) for (let y = .41; y < 200; y += 5) assert.equal(within(path, x, y), alone.some((p) => within(p, x, y)) ? 1 : 0, `${x} ${y}`)
  }
  assert.deepEqual([inHole(hole, .5, .5), inHole(hole, .05, .5), inHole(undefined, .5, .5)], [true, false, false])
  // kept with the item; what is no opening is left out
  assert.deepEqual(readHole({ ...hole, more: 1 }), hole); for (const no of [null, 7, {}, { ...hole, w: 0 }, { ...hole, x: -1 }, { ...hole, r: NaN }, { ...hole, h: '1' }]) assert.equal(readHole(no), undefined)
  const { loadable } = await import('../src/scene'), read = (value: unknown) => (loadable({ ...scene, items: [{ ...wall, hole: value } as typeof wall] })!.items[0] as { hole?: unknown }).hole
  assert.deepEqual([read(hole), read({ x: 2 }), read(undefined)], [hole, undefined, undefined])
})

test('colours that would draw the eye are made quieter, as light and of the same hue; the pastel set\'s stay', () => {
  const loud = readTheme(JSON.stringify({ place: 'a room', palette: { wall: '#ff66aa', paper: '#ffffff', line: '#ff0000', fill1: '#ff2266', fill2: '#00c8ff', ink: '#222222', accent: '#ff0055' } }), base)!.palette
  const spread = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c) }
  assert.ok(spread(loud.wall) < 45 && spread(loud.fill1) < 60 && spread(loud.fill2) < 95, JSON.stringify(loud)); assert.ok(parseInt(loud.fill1.slice(1, 3), 16) > parseInt(loud.fill1.slice(3, 5), 16), 'still a red')
  assert.deepEqual(readTheme(JSON.stringify({ place: 'a room', palette: PASTEL }), base)!.palette, PASTEL); assert.equal(quiet('#808080', .01), '#808080')
})

test('what the sheets of things and the empty views are asked for: after the backdrop, by name and place, in the set\'s colours', () => {
  const [room, bare, things, sill] = [emptyPrompt(base), barePrompt(base), thingsPrompt(base), sillPrompt(base)]
  for (const p of [room, bare, things, sill]) { assert.match(p, /^The attached picture is one finished screen/); assert.match(p, /Its colours are these and pale or muted neighbours of them: [^\n]*#f3eefa/); assert.match(p, /nothing bright, strong or dark in large areas/); assert.match(p, /No writing\.$/); PEOPLE.lastIndex = 0; assert.doesNotMatch(p, PEOPLE); assert.ok(p.length < 2600, String(p.length)) }
  assert.match(things, /two rows of three/); assert.match(things, /Top row[^\n]*1 a wide window[^\n]*2 a wall shelf[^\n]*3 a garland[^\n]*\nBottom row[^\n]*4 a whole bed[^\n]*5 a low round table[^\n]*6 a round woven basket/); assert.match(sill, /1 a long curtain[^\n]*2 a vase[^\n]*4 a stack[^\n]*5 the first one again/)
  for (const p of [things, sill]) assert.match(p, /transparent background/); assert.match(emptyPrompt(base, undefined, true), /tall 9:16/); assert.match(barePrompt(base, undefined, true), /tall 9:16/); assert.doesNotMatch(room, /bed|window/)
})

test('the things of a plan keep their places; what is off is the pastel set\'s', () => {
  const t = readTheme(JSON.stringify({ place: 'a cafe', wall: ['a shop window', 'a girl at a shelf'], floor: ['a counter', 7, 'a fig tree'], sill: 'x', hang: 'a linen curtain', bareView: 'a morning sky' }), base)!
  assert.deepEqual([t.wall, t.floor, t.sill, t.hang, t.bareView], [['a shop window', base.wall[1], base.wall[2]], ['a counter', base.floor[1], 'a fig tree'], base.sill, 'a linen curtain', 'a morning sky'])
  assert.match(themePrompt('English'), /"wall":\["","",""\],"floor":\["","",""\]/); assert.match(themePrompt('English'), /never draws the eye/)
})

test('a haze round everything on a sheet is told from soft edges', () => {
  const sheet = (haze: number, share: number) => { const d = new Uint8ClampedArray(1000 * 4); for (let i = 0; i < 1000; i++) d[i * 4 + 3] = i < 300 ? 255 : i < 300 + share * 1000 ? haze : 0; return d }
  assert.equal(isHazy(sheet(40, .08)), true); assert.equal(isHazy(sheet(40, .01)), false); assert.equal(isHazy(sheet(10, .5)), false); assert.equal(isHazy(sheet(120, .08)), false)
})

test('things put in later go behind all there is, the empty room in the place of the whole one, in one step', async () => {
  const { store } = await import('../src/scene')
  store.replace({ ...scene, talk: store.get().talk }); store.addScenes((now, from) => assembleKit(now, from, base, pics, make), false)
  const [, chat, , start] = store.project().scenes, picture = { id: 'u1', kind: 'image' as const, url: 'blob:x', name: 'x', x: 0, y: 0, w: 1, h: 1 }, look = () => { const s = store.project().scenes; return [s[1].backgroundAsset, s[1].items[0].id, s[3].backgroundAsset, s[3].items.length] }, before = look()
  const background = { from: 'set', url: 'url("blob:room")', asset: 'room' }
  assert.ok(store.addImages([{ scene: chat.id, items: [], under: [picture], background }, { scene: start.id, items: [], background, under: [{ ...picture, id: 'u2' }] }]))
  assert.deepEqual(look(), ['room', 'u1', 'wait', start.items.length + 1], 'another background stays'); store.undo(); assert.deepEqual(look(), before)
})

test('the bar moved or resized takes the day\'s line with it, the line alone goes alone; a copy is by itself, and one undo is enough', async () => {
  const { store } = await import('../src/scene'), at = (id: string) => { const i = store.get().items.find((i) => i.id === id)!; return [i.x, i.y] }
  for (const [W, H] of [[1920, 1080], [1080, 1920]]) {
    const from: Scene = { ...scene, width: W, height: H }, [, game, , , , cover] = assembleKit({ active: 's1', scenes: [from] }, from, base, { ...pics, things: six, sill: five }, make)
    for (const s of [game, cover]) {
      const both = s.items.filter((i) => i.group); if (!both.some((i) => i.kind === 'image')) continue
      assert.deepEqual(both.map((i) => i.kind).sort(), ['image', 'text'])
      store.replace(s); const [bar, line] = ['image', 'text'].map((k) => both.find((i) => i.kind === k)!), was = [at(bar.id), at(line.id)]
      store.place(bar.id, { x: bar.x + 30, y: bar.y - 20 }); assert.deepEqual([at(bar.id), at(line.id)], was.map(([x, y]) => [x + 30, y - 20]))
      store.undo(); assert.deepEqual([at(bar.id), at(line.id)], was)
      // made bigger, half as big again: the line where it was on the bar, its letters too; from the start each time, so nothing adds up
      const box = (id: string) => { const i = store.get().items.find((i) => i.id === id)!; return [i.x, i.y, i.w, i.h, 'size' in i ? i.size : 0] }, start = store.get().items, small = [box(bar.id), box(line.id)]
      store.begin(); for (const k of [.3, 1.1, 1.5]) store.resize(bar.id, { x: bar.x - 10, y: bar.y + 6, w: bar.w * k, h: bar.h * k }, start); store.end()
      const size = 'size' in line ? line.size : 0, near = (a: number[], b: number[]) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= .51), `${a} / ${b}`)
      near(box(line.id), [bar.x - 10 + (line.x - bar.x) * 1.5, bar.y + 6 + (line.y - bar.y) * 1.5, line.w * 1.5, line.h * 1.5, size * 1.5]); near(box(bar.id), [bar.x - 10, bar.y + 6, bar.w * 1.5, bar.h * 1.5, 0])
      store.undo(); assert.deepEqual([box(bar.id), box(line.id)], small, 'one step back')
      store.patch(line.id, { locked: true }); store.resize(bar.id, { x: bar.x, y: bar.y, w: bar.w * 2, h: bar.h * 2 }, store.get().items); assert.deepEqual(box(line.id), small[1], 'a locked one stays'); store.undo(); store.undo()
      // very small and big again, in two goes: the letters as they were
      const by = (k: number) => { const now = store.get().items, b = now.find((i) => i.id === bar.id)!; store.resize(bar.id, { x: b.x, y: b.y, w: b.w * k, h: b.h * k }, now) }; by(.2); by(5); assert.ok(Math.abs(box(line.id)[4] - size) <= size * .02 + .3, `${box(line.id)[4]} / ${size}`); store.undo(); if (box(line.id)[4] !== size) store.undo()
      // worn by a character, its place is from the character's: it goes alone
      store.patch(bar.id, { attachment: { of: 'c', slot: 'head' } } as never); store.resize(bar.id, { x: 0, y: 0, w: bar.w / 2, h: bar.h / 2 }, store.get().items); store.place(bar.id, { x: 5, y: 5 }); assert.deepEqual(box(line.id), small[1]); store.replace(s)
      store.place(line.id, { x: line.x + 5, y: line.y }); assert.deepEqual([at(bar.id), at(line.id)], [was[0], [was[1][0] + 5, was[1][1]]])
      store.duplicate(bar.id); assert.equal(store.get().items.filter((i) => i.group).length, 2)
    }
  }
})
