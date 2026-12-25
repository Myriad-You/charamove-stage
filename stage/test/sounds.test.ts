import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readStageCommand } from '../../protocol/src/stageCommands'
import { LANGUAGES } from '../src/i18n'
import { messages } from '../src/locales/messages'
import { makeSound, SOUND_RATE, wav } from '../src/soundMake'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) }, removeItem: (key: string) => { kept.delete(key) } } })
const { MADE, missingMade, MOST, nameAt, playAt, readSounds, reloadSounds, removeSound, restoreMade, setVolume, sounds } = await import('../src/sounds')

test('the sounds Stage comes with: as long as they say, heard, never clipped, silent at the end, the same each time, named in every language', () => {
  for (const s of MADE) {
    const pcm = makeSound(s.made), peak = pcm.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
    assert.ok(Math.abs(pcm.length / SOUND_RATE - s.secs) < .01, s.id); assert.ok(peak > .3 && peak < .5, `${s.id} ${peak}`); assert.ok(Math.abs(pcm.at(-1)!) < .001, s.id)
    assert.deepEqual(makeSound(s.made), pcm, s.id); assert.ok(LANGUAGES.every((l) => messages[s.name]?.[l.id]), s.name)
  }
})

test('a WAV: its header and its samples', async () => {
  const bytes = new DataView(await wav(new Float32Array([0, 1, -2])).arrayBuffer())
  assert.deepEqual([bytes.byteLength, bytes.getUint32(24, true), bytes.getInt16(44, true), bytes.getInt16(46, true), bytes.getInt16(48, true)], [50, SOUND_RATE, 0, 32767, -32767])
})

test('saved sounds are read whole: nothing saved is the four, a broken one is left out', () => {
  assert.deepEqual(readSounds(null), { list: [...MADE], volume: .7 }); assert.deepEqual(readSounds({ list: [] }).list, [])
  const own = { id: 'a', place: 4, name: 'horn', secs: 2 }
  assert.deepEqual(readSounds({ list: [own, own, { id: 'fail', name: 'x', secs: 9, made: 'fail' }, { id: 'gone', made: 'gone', name: 'x', secs: 1 }, { id: 'b', name: '', secs: 1 }, { id: 'c', name: 'c', secs: 0 }, null], volume: 7 }), { list: [{ ...MADE[3], place: 1 }, own], volume: 1 })
  assert.equal(readSounds({ list: Array.from({ length: 40 }, (_, i) => ({ id: String(i), name: 'n', secs: 1 })) }).list.length, MOST)
})

test('one taken out stays out and the others keep their numbers, until it is put back at its own; a number without a sound says so', () => {
  removeSound('drums'); assert.deepEqual(sounds().list.map((s) => s.id + s.place), ['ding1', 'applause3', 'fail4']); assert.deepEqual(readSounds(JSON.parse(kept.get('livliv-stage:sounds')!)).list, sounds().list)
  assert.deepEqual(missingMade(sounds().list).map((s) => s.id), ['drums']); restoreMade(); assert.deepEqual(sounds().list.map((s) => s.id), ['ding', 'drums', 'applause', 'fail']); assert.equal(nameAt(3), '掌声'); assert.equal(nameAt(5), null)
  assert.equal(playAt(5), false)
})

test('another tab was editing: moved here, what it saved is what is changed from here on', () => {
  const own = { id: 'theirs', place: 5, name: 'horn', secs: 2 }; kept.set('livliv-stage:sounds', JSON.stringify({ list: [...MADE, own], volume: .3 }))
  reloadSounds(); setVolume(.5); assert.deepEqual(readSounds(JSON.parse(kept.get('livliv-stage:sounds')!)), { list: [...MADE, own], volume: .5 })
})

test('the control API takes a sound and a scene by its number, for no character', () => {
  for (const what of ['sound', 'shot']) assert.deepEqual(readStageCommand({ do: what, id: '2' }), { do: what, id: '2' })
  for (const bad of [{ do: 'shot', id: 2 }, { do: 'shot', id: '2', character: 'a' }, { do: 'sound' }, { do: 'sound', id: 2 }, { do: 'sound', id: '0' }, { do: 'sound', id: '2', character: 'a' }, { do: 'sound', id: '2', on: true }]) assert.equal(readStageCommand(bad), null, JSON.stringify(bad))
})
