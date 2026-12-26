import assert from 'node:assert/strict'
import { test } from 'node:test'
import { messages } from '../src/locales/messages'
import { LANGUAGES } from '../src/i18n'
import { clock, contrast, LOOKS, lookPrompt, placeOf, readLook, readMade, readWidget, SLOTS_MOST, songFrom, SONGS_MOST, tierOf, timeOfDay, TIERS, WIDGET_LABEL, WIDGETS, type WidgetItem } from '../src/widgets'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
Object.assign(globalThis, { location: { search: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost' }, BroadcastChannel: undefined, window: globalThis, addEventListener: () => {}, document: { activeElement: null, documentElement: {} } })
const feed = await import('../src/widgetFeed'), { dayOf, frameInset, giftMotion, paintWidget, scallops, stillFor, wrap } = await import('../src/widgetPaint')
const WORDS = { thanks: 'Thanks {name}', goal: 'Goal', soon: 'Soon', done: 'Go', schedule: 'Week', songs: 'Songs' }

test('looks: every one readable and named in four languages; a broken one is made whole and readable', () => {
  for (const { label, look } of LOOKS) {
    assert.ok(LANGUAGES.every((l) => messages[label]?.[l.id]), label)
    assert.deepEqual(readLook(look), look, label)
    if (look.shape !== 'none') assert.ok(contrast(look.ink, look.bg) >= 4.5 && contrast(look.accent, look.bg) >= 3, label)
  }
  assert.deepEqual(readLook(null), LOOKS[0].look)
  const odd = readLook({ bg: '#fff0f0', ink: '#ffffff', accent: '#ffeeee', line: 'url(x)', alpha: 0, radius: 1e9, font: 'x', shape: 'pill', deco: 3 })
  assert.ok(contrast(odd.ink, odd.bg) >= 4.5 && contrast(odd.accent, odd.bg) >= 3)
  assert.deepEqual([odd.alpha, odd.radius, odd.font, odd.shape, odd.deco, odd.line], [.5, 60, 'round', 'pill', 'none', LOOKS[0].look.line])
})

test('a saved one is read whole, an emptied title stays empty, another kind is none of ours; each has a place on both stage shapes', () => {
  for (const type of WIDGETS) {
    assert.ok(LANGUAGES.every((l) => messages[WIDGET_LABEL[type]]?.[l.id]))
    const w = readWidget({ type }, WORDS, 'k')!; assert.equal(w.key, 'k'); assert.deepEqual(readWidget(w, WORDS, 'other'), w)
    for (const [W, H] of [[1920, 1080], [1080, 1920]]) { const p = placeOf(type, W, H); assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H) }
    // all of them at once: none on another, but for the two lists on an upright stage; and none there under a phone app's buttons
    const u = placeOf(type, 1080, 1920); assert.ok(u.x + u.w <= 900 || u.y + u.h <= 840 || u.y >= 1260, `${type} under the buttons`)
    for (const [W, H] of [[1920, 1080], [1080, 1920]]) for (const other of WIDGETS) if (other !== type && !(H > W && [type, other].every((t) => t === 'schedule' || t === 'songs'))) { const [a, b] = [placeOf(type, W, H), placeOf(other, W, H)]; assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${type} on ${other}, ${W}x${H}`) }
  }
  // the caption strip (scene.ts captionBar) starts 82% down: the chat is read above it
  const chat = placeOf('chat', 1920, 1080); assert.ok(chat.y + chat.h <= 1080 * .82)
  assert.equal(readWidget({ type: 'script' }, WORDS, 'k'), null)
  const goal = readWidget({ type: 'goal', title: '', target: -5, of: 'x' }, WORDS, 'k'); assert.ok(goal?.type === 'goal' && goal.title === '' && goal.target === 1 && goal.of === 'cheer')
})

test('thanks: the same viewer waiting is thanked once for all of it, and a long queue goes faster', () => {
  type Gift = Parameters<typeof feed.queueGift>[1]
  const queue: Gift[] = [], gift = (user: string, count: number, kind: Gift['kind'] = 'cheer', note = ''): Gift => ({ id: user + count, user, from: 'bilibili', note, kind, count })
  feed.queueGift(queue, gift('A', 100, 'cheer', 'hi')); feed.queueGift(queue, gift('B', 5)); feed.queueGift(queue, gift('A', 50)); feed.queueGift(queue, gift('A', 1, 'sub'))
  assert.deepEqual(queue.map((g) => [g.user, g.kind, g.count, g.note]), [['A', 'cheer', 150, 'hi'], ['B', 'cheer', 5, ''], ['A', 'sub', 1, '']])
  assert.deepEqual([feed.showFor(6, 0), feed.showFor(6, 6), feed.showFor(3, 50)], [6, 3, 2])
  assert.equal(feed.giftWords({ from: 'bilibili', kind: 'cheer', count: 30 }), '30 电池'); assert.equal(feed.giftWords({ from: 'twitch', kind: 'cheer', count: 30 }), '30 Bits')
})

test('a gift alert\'s pictures: read one by one, one that names no kept picture left out; one saved before has none', () => {
  const read = (more: object) => { const w = readWidget({ type: 'alert', ...more }, WORDS, 'k')!; assert.ok(w.type === 'alert'); return w }
  const old = read({ words: 'hi', secs: 5, volume: 0 }); assert.deepEqual([old.big, old.art], [1000, undefined])
  const pic = { asset: 'a1', url: 'blob:http://localhost/1' }
  assert.deepEqual(read({ art: [pic, null, { asset: 'c', url: 'picture:c' }] }).art, [pic, null, { asset: 'c', url: 'picture:c' }])
  assert.deepEqual(read({ art: [{ asset: 'a', url: 'https://elsewhere.test/x.png', more: 1 }, { url: 'blob:x' }, { asset: '../x', url: 'blob:x' }, pic] }).art, [{ asset: 'a', url: 'picture:a' }, null, null], 'three at most, no address of elsewhere')
  for (const none of [undefined, null, 'a', {}, [], [null, null, null], [3]]) assert.equal(read({ art: none }).art, undefined)
  assert.deepEqual([0, 2.4, 1e9, '9', NaN].map((big) => read({ big }).big), [2, 2, 1e6, 1000, 1000])
  assert.ok(TIERS.every((t) => LANGUAGES.every((l) => messages[t.label]?.[l.id])))
})

test('which picture: by what was given at once, all of it when a viewer gave again while waiting; a big one stays longer', () => {
  assert.deepEqual([999, 1000, 5000].map((count) => tierOf({ kind: 'cheer', count }, 1000)), [0, 1, 1]); assert.deepEqual([tierOf({ kind: 'sub', count: 1 }, 1000), tierOf({ kind: 'gift', count: 5000 }, 1000)], [2, 2])
  const queue: Parameters<typeof feed.queueGift>[0] = [], g = (count: number) => ({ id: String(count), user: 'A', from: 'bilibili' as const, note: '', kind: 'cheer' as const, count })
  feed.queueGift(queue, g(600)); assert.equal(tierOf(queue[0], 1000), 0); feed.queueGift(queue, g(500)); assert.deepEqual([queue.length, tierOf(queue[0], 1000)], [1, 1])
  assert.deepEqual([feed.showFor(5, 0, true), feed.showFor(5, 6, true)], [7, 2.5], 'not when many wait')
})

test('a gift\'s picture springs in and comes to rest, and only then is nothing drawn', () => {
  assert.equal(giftMotion(0).scale, 0); assert.deepEqual([giftMotion(1500), giftMotion(9000)], [{ scale: 1, lean: 0 }, { scale: 1, lean: 0 }])
  let big = 0, far = 0
  for (let ms = 0, last = giftMotion(0); ms <= 1600; ms += 4) { const m = giftMotion(ms); big = Math.max(big, m.scale); far = Math.max(far, Math.abs(m.lean)); assert.ok(Math.abs(m.scale - last.scale) < .06 && Math.abs(m.lean - last.lean) < .005, `no jump at ${ms}`); last = m }
  assert.ok(big > 1.03 && big < 1.1 && far > .02 && far < .06, `${big} ${far}`)
  const item = { id: 'i', x: 0, y: 0, w: 1, h: 1, kind: 'widget', ...readWidget({ type: 'alert', art: [null, { asset: 'a', url: 'blob:a' }, null] }, WORDS, 'i')! } as WidgetItem
  const at = (tier: 0 | 1, now: number) => stillFor(item, { ...feed.NOTHING, alert: { id: '', user: '', gift: '', note: '', tier, at: 0, until: 6000 } }, now)
  assert.deepEqual([at(1, 1450), at(1, 1500), at(0, 1450)], [0, 4180, 4230], 'the one without a picture as before')
})

test('a countdown: started, stopped where it stands, gone on with, run out and started over', () => {
  const left = (now: number) => Math.round(feed.leftOf(feed.liveNow().timers.t, 60, now))
  assert.equal(left(0), 60); feed.startTimer('t', 60, 1000); assert.equal(left(11_000), 50)
  feed.pauseTimer('t', 11_000); assert.equal(left(99_000), 50); feed.startTimer('t', 60, 100_000); assert.equal(left(110_000), 40)
  assert.equal(left(500_000), 0); feed.startTimer('t', 60, 500_000); assert.equal(left(500_000), 60); feed.resetTimer('t'); assert.equal(left(0), 60)
  assert.deepEqual([clock(299.2), clock(59), clock(3723), clock(-4)], ['5:00', '0:59', '1:02:03', '0:00'])
})

test('a goal is kept for the next start', () => {
  feed.setGoal('g', 12.4); assert.equal(feed.liveNow().goals.g, 12); assert.deepEqual(JSON.parse(kept.get('livliv-stage:goals')!), { g: 12 })
  feed.setGoal('g', -4); assert.equal(feed.liveNow().goals.g, 0)
})

test('a tab that takes over goes on from the goals as the other tab saved them', () => {
  feed.setGoal('g', 10); kept.set('livliv-stage:goals', JSON.stringify({ g: 900 })); feed.reloadGoals()
  assert.equal(feed.liveNow().goals.g, 900); feed.setGoal('g', feed.liveNow().goals.g + 5); assert.deepEqual(JSON.parse(kept.get('livliv-stage:goals')!), { g: 905 })
})

test('drawn only while something changes', () => {
  const item = (w: object) => ({ id: 'i', x: 0, y: 0, w: 1, h: 1, kind: 'widget', ...readWidget({ key: 'i', ...w }, WORDS, 'i')! }) as WidgetItem
  const live = { ...feed.NOTHING, chat: [{ id: '1', user: 'a', text: 'b', at: 0 }], alert: { id: '', user: '', gift: '', note: '', tier: 0 as const, at: 0, until: 6000 }, timers: { i: { ends: 10_500, left: 10 } } }
  assert.deepEqual([0, 5000, 9800, 11_000].map((now) => stillFor(item({ type: 'chat', stay: 10 }), live, now)), [0, 4680, 0, Infinity])
  assert.equal(stillFor(item({ type: 'chat', stay: 0 }), live, 5000), Infinity)
  assert.deepEqual([100, 3000, 5900, 7000].map((now) => stillFor(item({ type: 'alert' }), live, now)), [0, 2680, 0, Infinity])
  assert.deepEqual([stillFor(item({ type: 'countdown' }), live, 1000), stillFor(item({ type: 'countdown' }), live, 20_000), stillFor(item({ type: 'goal' }), live, 0)], [500, Infinity, Infinity])
})

test('words broken to fit: Chinese anywhere, English between words, a long word cut, the rest as …', () => {
  const width = (s: string) => [...s].length
  assert.deepEqual(wrap(width, '今天唱什么歌呀', 4, 9), ['今天唱什', '么歌呀'])
  assert.deepEqual(wrap(width, 'good evening all', 8, 9), ['good', 'evening', 'all'])
  assert.deepEqual(wrap(width, 'aaaaaaaaaa', 4, 9), ['aaaa', 'aaaa', 'aa'])
  assert.deepEqual(wrap(width, '一二三四五六七八九', 4, 2), ['一二三四', '五六七…'])
  assert.deepEqual(wrap(width, '   ', 4, 2), [])
})

test('a made style: JSON found in the answer, each part checked; anything else is no style', () => {
  const made = readMade('好的：```json\n{"bg":"#102030","ink":"#102031","accent":"#FFCC00","line":"#334455","alpha":0.9,"radius":12,"font":"serif","shape":"box","deco":"bubbles","thanks":"海风谢谢 {name}","goal":"深海计划","soon":"","done":{"a":1}}\n```')!
  assert.deepEqual([made.look.bg, made.look.ink, made.look.accent, made.look.deco, made.thanks, made.goal, made.soon, made.done], ['#102030', '#ffffff', '#ffcc00', 'bubbles', '海风谢谢 {name}', '深海计划', undefined, undefined])
  assert.equal(readMade('{"bg":"#102030","thanks":"谢谢"}')!.thanks, undefined, 'without {name} it can\'t thank anybody')
  for (const bad of ['', 'no', '{"bg":"red"}', '[1]', '{']) assert.equal(readMade(bad), null, bad)
  assert.match(lookPrompt('Japanese'), /in Japanese/)
})

test('a scalloped edge: more scallops on a longer edge, each about as wide', () => {
  const lobe = 46
  let last = 0
  for (let length = 120; length <= 2000; length += 37) {
    const { n, each } = scallops(length, lobe)
    assert.ok(n >= last, `${length}: ${n}`); last = n
    assert.ok(each >= lobe * .75 && each <= lobe * 1.25, `${length}: ${each}`)
  }
  assert.deepEqual([scallops(460, 46).n, scallops(920, 46).n, scallops(50, 46).n], [10, 20, 2])
  assert.ok(Math.abs(frameInset(1) - 34) < 1.5, 'at words of size 30 the inner box is about 34 in: a band of 26 and the scallops')
})

test('a look saved before frames is plain, with white paper and its own background as the panel', () => {
  const old = { bg: '#161a36', alpha: .86, ink: '#f2f3ff', accent: '#ffd66b', line: '#4b55a8', radius: 18, font: 'sans', shape: 'box', deco: 'stars' }
  const read = readLook(old)
  assert.deepEqual([read.frame, read.paper, read.panel], ['plain', '#ffffff', '#161a36'])
  assert.deepEqual(readLook({ ...old, frame: 'wavy', paper: 'pink', panel: '#ABCDEF' }), { ...read, panel: '#abcdef' })
  assert.equal(readLook({ ...old, frame: 'scallop' }).frame, 'scallop')
})

test('a look saved before frames is still the one in the list', () => {
  for (const { label, look } of LOOKS.filter((l) => l.look.frame === 'plain')) { const { frame: _f, paper: _p, panel: _n, ...before } = look; assert.deepEqual(readLook(before), look, label) }
})

test('one made very small is drawn, with a plain edge where there is no room for scallops', () => {
  // as strict as a canvas: a radius below 0 is an error, and would end a video in the making
  let arcs = 0
  const least = (r: number) => { if (r < 0) throw new RangeError(`radius ${r}`) }
  const g = new Proxy({} as Record<string, unknown>, { get: (o, key) => key in o ? o[key as string] : key === 'measureText' ? (t: string) => ({ width: t.length * 9 }) : key === 'arc' ? (_x: number, _y: number, r: number) => { arcs++; least(r) } : key === 'roundRect' ? (_x: number, _y: number, _w: number, _h: number, r: number) => least(r) : () => {} }) as unknown as CanvasRenderingContext2D
  const now = 1e6, look = LOOKS.find((l) => l.id === 'pastel')!.look, live = { chat: [{ id: 'a', user: 'someone', text: 'hello there', at: now - 5000 }], alert: { id: 'b', user: 'someone', gift: 'Bits', note: 'hi', tier: 1, at: now - 5000, until: now + 5000 }, goals: { k: 40 }, timers: {} }, slots = [{ when: 'Mon', what: 'hi' }, { when: '', what: '' }, { when: '', what: 'a long line of words' }], songs = ['one', '', 'two', 'three']
  const art = [null, { asset: 'a', url: 'blob:a' }, null]
  const paint = (type: string, w: number, h: number, size: number) => { arcs = 0; paintWidget(g, { id: 'w', kind: 'widget', x: 0, y: 0, w, h, ...readWidget({ type, look, size, art, slots, songs }, WORDS, 'k')! } as WidgetItem, live, now, 'sans-serif', undefined, () => ({ width: 300, height: 200 }) as HTMLImageElement); return arcs }
  for (const type of WIDGETS) for (const size of [16, 30, 80]) for (const [w, h] of [[300, 17], [17, 300], [1, 1], [17, 17], [40, 28], [28, 40], [34, 34], [60, 60], [400, 30]]) assert.doesNotThrow(() => paint(type, w, h, size), `${type} ${w}x${h} ${size}`)
  for (const type of ['goal', 'countdown', 'chat', 'clock', 'schedule', 'songs']) { assert.equal(paint(type, 300, 17, 30), 0, type); assert.ok(paint(type, 300, 90, 30) > 8, type) }
})

test('a schedule and a song list as saved: lines kept in their places, no more than there can be, anything else an empty line', () => {
  const read = (v: object) => readWidget(v, WORDS, 'k')!
  const week = read({ type: 'schedule', title: '', slots: [{ when: ' Wed 20:00 ', what: 'songs' }, null, { when: 3, what: 'x'.repeat(99) }, ...Array(40).fill({ when: 'a', what: 'b' })] })
  assert.ok(week.type === 'schedule' && week.title === '' && week.slots.length === SLOTS_MOST); assert.deepEqual(week.slots.slice(0, 2), [{ when: 'Wed 20:00', what: 'songs' }, { when: '', what: '' }]); assert.equal(week.slots[2].what.length, 60)
  const list = read({ type: 'songs', songs: ['a', 7, '', 'b', ...Array(99).fill('c')] }); assert.ok(list.type === 'songs' && list.title === 'Songs' && list.songs.length === SONGS_MOST); assert.deepEqual(list.songs.slice(0, 4), ['a', '', '', 'b'])
  for (const bad of [undefined, 'a', {}]) { const a = read({ type: 'songs', songs: bad }), b = read({ type: 'schedule', slots: bad }); assert.ok(a.type === 'songs' && !a.songs.length && b.type === 'schedule' && !b.slots.length) }
  const clock = read({ type: 'clock' }), bare = read({ type: 'clock', date: false }); assert.ok(clock.type === 'clock' && clock.date && bare.type === 'clock' && !bare.date)
})

test('the songs gone through past the empty lines, to all sung and back; where it is is kept with them', () => {
  const songs = ['a', '', 'b', 'c', ' ']
  assert.deepEqual([songFrom(songs, 0, 1), songFrom(songs, 2, 1), songFrom(songs, 3, 1), songFrom(songs, 5, -1), songFrom(songs, 2, -1), songFrom(songs, 0, -1), songFrom([], 0, 1)], [2, 3, 5, 3, 0, 0, 0])
  assert.deepEqual([3, -2, 999, 'x', undefined].map((at) => { const w = readWidget({ type: 'songs', songs, at }, WORDS, 'k')!; return w.type === 'songs' && w.at }), [3, 0, SONGS_MOST, 0, 0])
})

test('what a schedule and a song list say: every line of a week; the songs round the one on now; samples only while editing', () => {
  const g = (said: string[]) => new Proxy({} as Record<string, unknown>, { get: (o, key) => key in o ? o[key as string] : key === 'measureText' ? (t: string) => ({ width: t.length * 9 }) : key === 'fillText' ? (t: string) => said.push(t) : () => {}, set: (o, key, v) => { o[key as string] = v; return true } }) as unknown as CanvasRenderingContext2D
  const say = (v: object, at = 0, samples?: Parameters<typeof paintWidget>[5]) => { const said: string[] = []; paintWidget(g(said), { id: 'w', kind: 'widget', x: 0, y: 0, w: 500, h: 300, ...readWidget({ ...v, at }, WORDS, 'k')! } as WidgetItem, feed.NOTHING, 0, 'x', samples); return said }
  const songs = ['a1', 'a2', '', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'], samples = { chat: [], gift: { user: '', gift: '', note: '' }, slots: [{ when: 'Fri', what: 'demo' }], songs: ['demo'] }
  const slots = Array.from({ length: 14 }, (_, i) => ({ when: `d${i}`, what: `w${i}` })), week = say({ type: 'schedule', slots })
  assert.ok(week.includes('Week') && slots.every((s) => week.includes(s.when) && week.includes(s.what)))
  const third = say({ type: 'songs', songs }, 3); assert.ok(third.includes('3 / 8') && third.includes('♪') && third.includes('a2') && third.includes('a3') && !third.includes('a1') && !third.includes('a8'), third.join())
  assert.deepEqual(third.filter((t) => t === '3'), [], 'the one on has a note for its number')
  const done = say({ type: 'songs', songs }, 9); assert.ok(done.includes('8 / 8') && done.includes('a8') && !done.includes('♪'))
  for (const type of ['schedule', 'songs']) { assert.ok(!say({ type }).some((t) => t === 'demo')); assert.ok(say({ type }, 0, samples).includes('demo')); assert.ok(!say({ type, slots, songs }, 0, samples).includes('demo')) }
})

test('a clock: this computer\'s time and the day in the app\'s language, drawn again as the minute turns', () => {
  const at = new Date(2026, 11, 23, 9, 5, 12, 300).getTime(), item = { id: 'i', x: 0, y: 0, w: 1, h: 1, kind: 'widget', ...readWidget({ type: 'clock' }, WORDS, 'i')! } as WidgetItem
  assert.equal(timeOfDay(at), '09:05'); assert.equal(stillFor(item, feed.NOTHING, at), 47_700); assert.equal(stillFor(item, feed.NOTHING, at + 47_700), 60_000)
  assert.equal(dayOf(at, 'zh-Hans'), '12月23日周三'); assert.match(dayOf(at, 'en'), /Wed.*Dec 23/); assert.match(dayOf(at, 'ja'), /12月23日.*水/)
})
