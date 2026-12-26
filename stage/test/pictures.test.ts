// The editor's side of the output window's pictures (src/output/pictures.ts): who is watching a character gets each
// frame, and one whose window is gone is dropped.
import assert from 'node:assert/strict'
import { test } from 'node:test'

// link.ts opens a channel as it loads, and Node's would keep the test running: none here
Object.assign(globalThis, { BroadcastChannel: undefined, location: { search: '', pathname: '/' }, window: {} })
const { nextPicture, offerPictures, pictureDrawn } = await import('../src/output/pictures')
type Cast = { watch: (id: string, view: (from: unknown) => void) => () => void; parts: (id: string) => unknown }
const cast = () => (window as unknown as { stageCast?: Cast }).stageCast
const canvas = {} as HTMLCanvasElement

test('each frame goes to who watches that character, until they leave or the editor stops offering', () => {
  const withdraw = offerPictures(() => undefined), seen: string[] = []
  pictureDrawn('a', canvas)  // nobody watches
  const leave = cast()!.watch('a', (from) => { assert.equal(from, canvas); seen.push('a1') })
  cast()!.watch('a', () => seen.push('a2')); cast()!.watch('b', () => seen.push('b'))
  pictureDrawn('a', canvas); assert.deepEqual(seen.splice(0), ['a1', 'a2'])
  leave(); pictureDrawn('a', canvas); assert.deepEqual(seen.splice(0), ['a2'])
  withdraw(); pictureDrawn('b', canvas); assert.deepEqual(seen, [])
  assert.equal(cast(), undefined)
})

test('a view whose window is gone is dropped, and the others still get the frame', () => {
  const withdraw = offerPictures(() => undefined)
  let calls = 0, got = 0
  cast()!.watch('a', () => { calls++; throw new Error('gone') }); cast()!.watch('a', () => { got++ })
  pictureDrawn('a', canvas); pictureDrawn('a', canvas)
  assert.deepEqual([calls, got], [1, 2])
  withdraw()
})

test('one frame copied for a picture of the cast, and none when it never comes', async () => {
  const still = { width: 0, height: 0, getContext: () => ({ drawImage: (from: unknown) => { copied = from } }) }; let copied: unknown
  Object.assign(globalThis, { document: { createElement: () => still } })
  const next = nextPicture('n'), frame = { width: 4, height: 6 } as HTMLCanvasElement
  pictureDrawn('n', canvas); pictureDrawn('n', frame)  // the first has no size yet
  assert.equal(await next, still); assert.deepEqual([copied, still.width, still.height], [frame, 4, 6])
  assert.equal(await nextPicture('n', 5), null)
})
