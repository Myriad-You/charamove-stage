import assert from 'node:assert/strict'
import { test } from 'node:test'
import { can, FORMATS, isFormat } from '../src/bodies/formats'
import { TRACKING_PARAMETERS } from '@livliv-dev/player/tracking'

test('what each character format can do', () => {
  const told = Object.fromEntries(Object.entries(FORMATS).map(([format, c]) => [format, {
    does: (['webgl', 'expressions', 'headShot', 'pixelated'] as const).filter((what) => c[what]).join(' '),
    label: !!c.label, untracked: TRACKING_PARAMETERS.filter((key) => !c.tracks(key)),
  }]))
  assert.deepEqual(told.livliv, { does: 'webgl expressions headShot', label: false, untracked: [] })
  assert.deepEqual(told.vrm, { does: 'webgl expressions', label: true, untracked: ['browLY', 'browRY'] })
  assert.deepEqual(told.figure, { does: 'webgl expressions', label: true, untracked: [] })
  assert.deepEqual([told.png.does, told.png.label], ['pixelated', true], 'a PNGTuber draws in 2D and has moves only')
  assert.deepEqual(TRACKING_PARAMETERS.filter((key) => can('png').tracks(key)).sort(), ['angleX', 'angleY', 'angleZ', 'bodyX', 'eyeLOpen', 'eyeROpen', 'mouthOpen'])
})

test('a format read from a file or a friend is one of these', () => {
  for (const format of ['livliv', 'vrm', 'png', 'figure']) assert.equal(isFormat(format), true)
  for (const other of ['', 'PNG', 'toString', 'constructor', undefined, null, 3, ['png']]) assert.equal(isFormat(other), false)
})
