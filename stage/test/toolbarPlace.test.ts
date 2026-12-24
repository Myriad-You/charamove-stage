import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toolbarPlace } from '../src/toolbarPlace.ts'

// a stage of 872 × 490 with 32 round it and 28 for its foot, in a window whose bar over the stage ends 65 down it
const stage = { w: 872, h: 490 }, view = { x: -32, y: -32, w: 936, h: 582 }, HIGH = 38
const place = (item: { x: number; y: number; w: number; h: number }, over = view, bar = 65) => toolbarPlace(item, stage, over, 200, bar)

test('over what is selected, and clear of the bar over the stage', () => {
  assert.deepEqual(place({ x: 320, y: 200, w: 230, h: 300 }), { x: 435, y: 200 - 10 - HIGH })
  assert.equal(place({ x: 320, y: 60, w: 230, h: 300 }).y, 65 + 6)
  assert.equal(place({ x: 320, y: 60, w: 230, h: 300 }, view, -100).y, 60 - 10 - HIGH)
})

test('under it where there is no room above', () => {
  assert.equal(place({ x: 320, y: 10, w: 230, h: 200 }).y, 210 + 34)
})

test('a character that reaches from the top to below the window keeps it in sight, clear of the stage', () => {
  assert.equal(place({ x: 200, y: 20, w: 460, h: 680 }).y, 550 - 6 - HIGH)
})

test('off the stage on any side, or scrolled out of sight, it stays where it can be pressed', () => {
  for (const item of [{ x: 300, y: -400, w: 230, h: 300 }, { x: 300, y: 900, w: 230, h: 300 }, { x: -900, y: 200, w: 230, h: 300 }, { x: 1700, y: 200, w: 230, h: 300 }])
    for (const over of [view, { x: 500, y: 700, w: 936, h: 582 }]) {
      const at = place(item, over, over.y + 97)
      assert.ok(at.x - 200 >= over.x && at.x + 200 <= over.x + over.w, `${JSON.stringify(item)} across ${at.x}`)
      assert.ok(at.y >= over.y + 97 && at.y + HIGH <= over.y + over.h, `${JSON.stringify(item)} down ${at.y}`)
    }
})
