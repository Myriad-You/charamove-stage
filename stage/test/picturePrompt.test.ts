// What an image model is asked for (src/picturePrompt.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { colourName, picturePrompt } from '../src/picturePrompt'
import { LOOKS } from '../src/widgets'

const night = LOOKS.find((l) => l.id === 'night')!.look, one = { like: true, cast: [.5] }

test('the streamer\'s words first, cut at 600', () => {
  assert.ok(picturePrompt(' 灯塔 ', 'background', night, one).startsWith('灯塔\n\n')); assert.ok(picturePrompt('字'.repeat(700), 'sticker', night, one).startsWith('字'.repeat(600) + '\n'))
})

test('colours in words, never as codes', () => {
  for (const { look } of LOOKS) for (const what of ['background', 'sticker'] as const) assert.doesNotMatch(picturePrompt('x', what, look, one), /#[0-9a-f]{3}/i)
  assert.deepEqual(['#ffffff', '#fffaf0', '#fff1f6', '#161a36', '#ffd66b', '#ff4fa3', '#39e6d0', '#b8641b', '#808080', '#000000', '#c93a74', '#a2392f', '#cfc4b0'].map(colourName),
    ['white', 'cream white', 'very pale pink', 'dark blue', 'yellow', 'pink', 'turquoise', 'caramel brown', 'grey', 'black', 'pink', 'red', 'beige'])
  assert.match(picturePrompt('x', 'background', LOOKS.find((l) => l.id === 'clear')!.look, one), /small things: yellow\.\n/, 'bare words have no box to match')
})

test('room is left where the cast stands', () => {
  const ask = (cast: number[], upright = false) => picturePrompt('x', 'background', night, { like: true, cast, upright })
  assert.match(ask([.5]), /a character is put in front of it, in the middle,[^]*to the left and to the right of the middle/)
  assert.match(ask([.28, .72]), /two characters are put in front of it, on the left and on the right,[^]*Behind the characters it opens/)
  assert.match(ask([.5], true), /above and beside the character/)
  assert.doesNotMatch(ask([]), /in front of it/)
})

test('it is told of a picture only when it is shown one', () => {
  for (const what of ['background', 'sticker'] as const) { assert.match(picturePrompt('x', what, night, one), /attached picture/); assert.doesNotMatch(picturePrompt('x', what, night, { ...one, like: false }), /attached/) }
})

test('a model that takes few words gets the short form, whole', () => {
  for (const { look } of LOOKS) for (const said of ['灯塔', '字'.repeat(600)]) { const p = picturePrompt(said, 'background', look, { like: false, cast: [.5], most: 1000 }); assert.ok(p.length <= 1000, String(p.length)); assert.match(p, /panels?\.$/); assert.ok(p.startsWith(said.slice(0, 300))) }
})
