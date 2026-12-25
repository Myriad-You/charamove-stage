import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flagFrom, flags } from '../src/flags.ts'

const on = (from: Parameters<typeof flagFrom>[1]) => flagFrom('charamove-import', from)

test('a flag is off until something turns it on', () => {
  assert.equal(flags.charamoveImport, false)
  assert.equal(on({}), false)
  assert.equal(on({ address: '', kept: null, build: undefined }), false)
  assert.equal(on({ address: 'another', build: 'charamove-import-2' }), false)
})

test('the address counts before what was kept, and that before the build', () => {
  assert.equal(on({ build: 'charamove-import' }), true)
  assert.equal(on({ build: 'charamove-import', kept: '-charamove-import' }), false)
  assert.equal(on({ build: 'charamove-import', kept: '-charamove-import', address: 'another, charamove-import' }), true)
  assert.equal(on({ kept: 'charamove-import', address: '-charamove-import' }), false)
  assert.equal(on({ address: 'charamove-import,-charamove-import' }), false)
})
