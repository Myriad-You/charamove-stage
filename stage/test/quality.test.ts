import assert from 'node:assert/strict'
import test from 'node:test'
import { frameRate, HIDDEN_FPS, refreshRate } from '../src/quality.ts'

const plain = { hidden: false, making: false, hz: 60 }, rates = (o: object, screens: number[]) => screens.map((hz) => Math.round(10 * frameRate({ ...plain, ...o, hz })) / 10)
test('a character is drawn no more often than it is of use', () => {
  assert.deepEqual(rates({}, [30, 60, 75, 90, 100]), Array(5).fill(Infinity), 'every frame of an ordinary screen')
  assert.deepEqual(rates({}, [120, 144, 165, 240]), [60, 72, 55, 60])
  assert.deepEqual(rates({ fps: 30 }, [30, 60, 75, 120, 144]), [30, 30, 37.5, 30, 28.8])
  assert.equal(frameRate({ ...plain, making: true }), HIDDEN_FPS)
  assert.equal(frameRate({ ...plain, hidden: true, fps: 30 }), HIDDEN_FPS)
  assert.equal(frameRate({ ...plain, unseen: true, hz: 144 }), HIDDEN_FPS)
})

/** a screen's animation frame times as a page sees them: some missed, the clock no finer than `grain` ms */
const seen = (hz: number, grain: number, missed = (_: number) => false) => Array.from({ length: 90 }, (_, i) => i).filter((i) => !missed(i)).slice(0, 40).map((i) => Math.round((1000 + i * 1000 / hz) / grain) * grain)
test('the screen\'s rate is told by a coarse clock and on a busy page', () => {
  for (const hz of [60, 75, 100, 120, 144, 165, 240]) for (const grain of [.001, .1, 1]) assert.equal(refreshRate(seen(hz, grain)), hz, `${hz} Hz, ${grain} ms`)
  assert.equal(refreshRate(seen(144, .1, (i) => i % 5 === 1 || i % 7 === 3)), 144)
  assert.equal(refreshRate([5]), 60)
})
test('the frames kept are shown equally long', () => {
  // the player's own loop (@livliv-dev/player, play): draws once the time due is less than half a frame away
  for (const hz of [120, 144, 165, 240]) for (const grain of [.1, 1]) {
    const gap = 1000 / frameRate({ ...plain, hz: refreshRate(seen(hz, grain)) }), drawn: number[] = []; let due = 0
    for (let i = 0; i < hz * 20; i++) { const n = i * 1000 / hz; if (n < due - 500 / hz) continue; due = n - due < gap ? due + gap : n + gap; drawn.push(i) }
    const steps = drawn.slice(2).map((i, k) => i - drawn[k + 1])
    assert.equal(new Set(steps).size, 1, `${hz} Hz, ${grain} ms: ${[...new Set(steps)]}`)
  }
})
