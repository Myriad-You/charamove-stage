import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bar, ownTitleBar } from '../titleBar'

test('the Stage editor draws its own title bar on macOS and Windows, nothing else does', () => {
  assert.deepEqual(['darwin', 'win32', 'linux'].map((platform) => ownTitleBar(true, platform)), [true, true, false])
  assert.equal(ownTitleBar(false, 'darwin'), false, 'the website, an output, a stage window')
})

test('the window\'s buttons stand in the middle of the bar, light on a dark one, and grow with it', () => {
  for (const show of [false, true]) for (const zoom of [.8, 1, 1.25, 2]) {
    const b = bar(show, zoom)
    assert.equal(b.height, Math.round((show ? 34 : 56) * zoom))
    assert.ok(Math.abs(b.at.y + 7 - b.height / 2) <= .5, `${show} ${zoom}: ${b.at.y}`)
  }
  assert.notEqual(bar(false).symbolColor, bar(true).symbolColor)
  assert.ok(![false, true].some((show) => bar(show).at.y === 9), 'the one height a Mac takes for its own place')
})
