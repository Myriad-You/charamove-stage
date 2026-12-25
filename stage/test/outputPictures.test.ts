// The output window copies the characters its editor drew (src/output/pictures.ts). On the web another tab can become the
// editor (src/tabs.ts), out of this window's reach: the output then loads again, to draw the characters itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'

let hear: (m: object) => void = () => {}, reloads = 0, now = 1000
class Channel { set onmessage(f: (e: { data: object }) => void) { hear = (data) => f({ data }) } postMessage() {} close() {} }
const cast = { watch: () => () => {}, parts: () => undefined }, opener: { stageCast?: object } = { stageCast: cast }
Object.assign(globalThis, { BroadcastChannel: Channel, location: { search: '?output=1', pathname: '/', reload: () => { reloads++ } }, window: { opener, addEventListener() {}, removeEventListener() {} } })
const { copiesPictures } = await import('../src/output/pictures')
/** the editor's poses, sixty a second, for this long */
const poses = (ms: number) => { for (const end = now + ms; now < end; now += 16) hear({ t: 'pose', id: 'a', pose: {} }) }

test('an output whose editor is another tab now loads again; one whose editor plays, stops or reloads does not', (t) => {
  t.mock.method(performance, 'now', () => now)
  assert.equal(copiesPictures, true)
  poses(10_000); assert.equal(reloads, 0, 'its editor plays')
  now += 60_000; poses(1000); assert.equal(reloads, 0, 'after a pause')
  // it reloads: its last pose may come after its pictures went, the next ones a while later, just before its pictures
  delete opener.stageCast; poses(100); now += 8000; poses(200); opener.stageCast = cast; poses(5000); assert.equal(reloads, 0, 'its editor reloaded')
  delete opener.stageCast; poses(1500); assert.equal(reloads, 0); poses(1000); assert.equal(reloads, 1, 'another tab edits')
})
