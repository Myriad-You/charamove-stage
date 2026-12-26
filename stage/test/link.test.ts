// The output window (src/link.ts openOutput) keeps its opener: it copies the characters the editor drew
// (src/output/pictures.ts) and holds no WebGL context of its own. It has no name, so a new one never turns out to be the
// one just told to go, and one asked for and not yet connected isn't asked for twice.
import assert from 'node:assert/strict'
import { test } from 'node:test'

const opened: string[][] = []
let refuses = false
// Node's BroadcastChannel would keep the test running: unref'd, as a page's goes with the page
const Native = BroadcastChannel
class Channel extends Native { constructor(name: string) { super(name); (this as unknown as { unref(): void }).unref() } }
Object.assign(globalThis, {
  BroadcastChannel: Channel,
  location: { search: '', pathname: '/' },
  screen: { availWidth: 1920, availHeight: 1080 },
  window: { devicePixelRatio: 1, open: (...args: string[]) => { opened.push(args); return refuses ? null : {} } },
})
const { closeOutput, openOutput, outputClear, outputNeedsClear, outputOpen } = await import('../src/link')
const output = new Channel('livliv-stage')
/** a message from the output window, once the editor's side has it (a channel of the test's own, held open until it
 *  hears it, hears it the same moment) */
const say = (m: object) => new Promise<void>((resolve) => { const ear = new Native('livliv-stage'); ear.onmessage = () => { ear.close(); setTimeout(resolve) }; output.postMessage(m) })

test('the output window opens with its editor in reach, at the scene\'s size, transparent when asked', () => {
  openOutput(1280, 720, true)
  assert.equal(opened.length, 1)
  const [url, name, features] = opened[0]
  assert.equal(url, '/?output=1&clear=1')
  assert.equal(name, '_blank')
  assert.deepEqual(features.split(','), ['width=1280', 'height=720'])
})

test('asked again before it connects: not a second window; once connected and closed, a new one', async () => {
  openOutput(1280, 720, false)
  assert.equal(opened.length, 1, 'still waiting for the first one')
  await say({ t: 'hello' })
  assert.equal(outputOpen(), true)
  closeOutput()
  assert.equal(outputOpen(), false)
  openOutput(1280, 720, false)
  assert.equal(opened.length, 2)
  // the new one says goodbye before it ever said hello (closed at once): asking again opens one
  await say({ t: 'bye' })
  openOutput(1280, 720, false)
  assert.equal(opened.length, 3)
})

test('a new output window tells one that went quiet (covered and slowed down) to go, so there are never two', async () => {
  closeOutput()
  const heard: string[] = [], ear = new Channel('livliv-stage')
  await new Promise((resolve) => setTimeout(resolve, 20))
  ear.onmessage = (e: MessageEvent) => heard.push(e.data.t)
  const before = opened.length
  openOutput(1280, 720, false)
  await new Promise((resolve) => setTimeout(resolve, 20))
  ear.close()
  assert.deepEqual([heard, opened.length - before], [['close'], 1])
  closeOutput()
})

test('one the browser refused to open can be asked for again at once', () => {
  closeOutput()
  const before = opened.length
  refuses = true; openOutput(1280, 720, false); refuses = false
  openOutput(1280, 720, false)
  assert.equal(opened.length - before, 2)
  closeOutput()
})

test('the output window is see-through when any scene of the project is, in the desktop app only: switching scenes never needs another', () => {
  const project = (...backgrounds: string[]) => ({ scenes: backgrounds.map((background) => ({ background })) })
  assert.equal(outputClear(project('url("blob:room")', 'transparent', '#fff'), true), true, 'an opaque scene showing, a transparent one in the project')
  assert.equal(outputClear(project('transparent'), true), true)
  assert.equal(outputClear(project('#00b140', '#fff'), true), false)
  assert.equal(outputClear(project('transparent'), false), false, 'a web page has no see-through window: green, and a chroma key')
  assert.equal(outputClear(project('transparent')), false, 'outside the shell by default')
})

test('a see-through window stays when the last transparent scene goes; an opaque one is opened again when one comes', () => {
  closeOutput(); openOutput(1280, 720, true)
  assert.deepEqual([outputNeedsClear(true), outputNeedsClear(false)], [false, false])
  closeOutput(); openOutput(1280, 720, false)
  assert.deepEqual([outputNeedsClear(true), outputNeedsClear(false)], [true, false])
  closeOutput()
})

test('an editor that reloads takes the window\'s own word for whether it is see-through: it isn\'t opened again for nothing', async () => {
  // what was asked for last is an opaque one; the one that says it is there is see-through
  openOutput(1280, 720, false); await say({ t: 'alive', clear: true })
  assert.deepEqual([outputOpen(), outputNeedsClear(true)], [true, false])
  await say({ t: 'alive', clear: false }); assert.equal(outputNeedsClear(true), true)
  closeOutput()
})
