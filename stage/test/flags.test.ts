import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flagFrom, flags } from '../src/flags.ts'

const on = (from: Parameters<typeof flagFrom>[1]) => flagFrom('charamove-logo', from)

test('a flag is off until something turns it on', () => {
  assert.equal(flags.charamoveLogo, false)
  assert.equal(on({}), false)
  assert.equal(on({ address: '', kept: null, build: undefined }), false)
  assert.equal(on({ address: 'another', build: 'charamove-logo-2' }), false)
})

test('the address counts before what was kept, and that before the build', () => {
  assert.equal(on({ build: 'charamove-logo' }), true)
  assert.equal(on({ build: 'charamove-logo', kept: '-charamove-logo' }), false)
  assert.equal(on({ build: 'charamove-logo', kept: '-charamove-logo', address: 'another, charamove-logo' }), true)
  assert.equal(on({ kept: 'charamove-logo', address: '-charamove-logo' }), false)
  assert.equal(on({ address: 'charamove-logo,-charamove-logo' }), false)
})
