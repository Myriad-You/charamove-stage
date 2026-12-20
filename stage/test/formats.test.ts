import assert from 'node:assert/strict'
import { test } from 'node:test'
import { can, FORMATS, isFormat } from '../src/bodies/formats'
import { LANGUAGES } from '../src/i18n'
import { messages } from '../src/locales/messages'
import { TRACKING_PARAMETERS } from '@livliv-dev/player/tracking'

test('what each character format can do', () => {
  const told = Object.fromEntries(Object.entries(FORMATS).map(([format, c]) => [format, {
    does: (['webgl', 'expressions', 'headShot', 'pixelated'] as const).filter((what) => c[what]).join(' '),
    label: c.label, untracked: TRACKING_PARAMETERS.filter((key) => !c.tracks(key)),
  }]))
  assert.deepEqual(told.livliv, { does: 'webgl expressions headShot', label: null, untracked: [] })
  assert.deepEqual(told.vrm, { does: 'webgl expressions', label: 'VRM', untracked: ['browLY', 'browRY'] })
  assert.deepEqual(told.figure, { does: 'webgl expressions', label: '2.5D 形象', untracked: [] })
  assert.deepEqual([told.png.does, told.png.label], ['pixelated', '立绘'], 'a PNGTuber draws in 2D and has moves only')
  assert.deepEqual(TRACKING_PARAMETERS.filter((key) => can('png').tracks(key)).sort(), ['angleX', 'angleY', 'angleZ', 'bodyX', 'eyeLOpen', 'eyeROpen', 'mouthOpen'])
})

test('what a format is called is said in every language', () => {
  for (const label of Object.values(FORMATS).flatMap((c) => c.label && c.label !== 'VRM' ? [c.label] : []))
    assert.ok(LANGUAGES.every(({ id }) => messages[label]?.[id]), label)
})

test('a format read from a file or a friend is one of these', () => {
  for (const format of ['livliv', 'vrm', 'png', 'figure']) assert.equal(isFormat(format), true)
  for (const other of ['', 'PNG', 'toString', 'constructor', undefined, null, 3, ['png']]) assert.equal(isFormat(other), false)
})
