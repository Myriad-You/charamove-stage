// The sound effects Stage comes with (sounds.ts), made here from numbers, so there is no file and no licence to them: a
// bell, a drum roll-off, applause, a sad trombone. Each is the same every time (a seeded noise). Pure: test/sounds.test.ts.

export const SOUND_RATE = 44_100
export type MadeSound = 'ding' | 'drums' | 'applause' | 'fail'

/** the same noise every time: mulberry32, −1 .. 1 */
function noise(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2_147_483_648 - 1
  }
}
/** a band of the sound round `hz` (a state variable filter): what it lets through of each sample */
function band(hz: number, q: number) {
  const g = Math.tan(Math.PI * hz / SOUND_RATE), k = 1 / q, a = 1 / (1 + g * (g + k))
  let low = 0, mid = 0
  return (v: number) => {
    const high = v - low, m = a * (mid + g * high), l = low + g * m
    mid = 2 * m - mid; low = 2 * l - low
    return m * k
  }
}
const seconds = (s: number) => new Float32Array(Math.round(s * SOUND_RATE))
/** the loudest at `peak`, what stands out of it pressed down by `press` first, the last 30 ms going out */
function finish(out: Float32Array, peak: number, press = 0) {
  let most = 0
  for (const v of out) most = Math.max(most, Math.abs(v))
  if (press) { for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] / (most || 1) * press); most = Math.tanh(press) }
  const tail = Math.round(.03 * SOUND_RATE)
  for (let i = 0; i < out.length; i++) out[i] *= (peak / (most || 1)) * Math.min(1, (out.length - 1 - i) / tail)
  return out
}

function ding() {
  const out = seconds(1.5)
  for (const [times, loud, last] of [[1, 1, .55], [2.01, .35, .4], [2.76, .3, .25], [5.4, .16, .1]]) for (let i = 0; i < out.length; i++) {
    const t = i / SOUND_RATE
    out[i] += Math.sin(2 * Math.PI * 1318.51 * times * t) * loud * Math.exp(-t / last) * Math.min(1, t / .002)
  }
  return finish(out, .45)
}

/** two toms and a cymbal */
function drums() {
  const out = seconds(1.7), rnd = noise(7), hiss = [band(5200, .8), band(8600, .7)]
  for (const [at, hz] of [[0, 150], [.17, 112]]) {
    let turn = 0
    for (let i = Math.round(at * SOUND_RATE), n = 0; n < .4 * SOUND_RATE; i++, n++) {
      const t = n / SOUND_RATE
      turn += 2 * Math.PI * hz * (1 + .9 * Math.exp(-t / .025)) / SOUND_RATE
      out[i] += Math.sin(turn) * 1.3 * Math.exp(-t / .13) + rnd() * .35 * Math.exp(-t / .008)
    }
  }
  for (let i = Math.round(.4 * SOUND_RATE), n = 0; i < out.length; i++, n++) {
    const t = n / SOUND_RATE, v = rnd()
    out[i] += (hiss[0](v) + hiss[1](v)) * .7 * (.75 * Math.exp(-t / .3) + .25 * Math.exp(-t / .03))
  }
  return finish(out, .45, 1.6)
}

/** some seventy people clapping, each at a pace and a pitch of their own */
function applause() {
  const long = 3, out = seconds(long), rnd = noise(21), some = (from: number, to: number) => from + (rnd() + 1) / 2 * (to - from)
  for (let who = 0; who < 70; who++) {
    const pace = some(.17, .27), hz = some(850, 2300), near = some(.25, 1), from = some(0, .35), until = some(long - 1.1, long - .1)
    for (let at = from; at < until; at += pace * some(.88, 1.12)) {
      const body = band(hz * some(.92, 1.08), 1.6), start = Math.round(at * SOUND_RATE), loud = near * some(.6, 1) * Math.min(1, (long - at) / 1.2)
      for (let n = 0; n < .035 * SOUND_RATE && start + n < out.length; n++) out[start + n] += body(rnd() * Math.exp(-n / SOUND_RATE / .006)) * loud
    }
  }
  return finish(out, .42, 2.6)
}

/** a trombone going down four steps, the last one wavering */
function fail() {
  const out = seconds(2.3), notes = [[0, .3, 293.66], [.34, .3, 277.18], [.68, .3, 261.63], [1.02, 1.22, 246.94]]
  for (const [at, last, hz] of notes) {
    let turn = 0, dull = 0, soft = 0
    for (let i = Math.round(at * SOUND_RATE), n = 0; n < last * SOUND_RATE && i < out.length; i++, n++) {
      const t = n / SOUND_RATE, end = last > 1, waver = end ? 1 + .025 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / .25) - .05 * t : 1 - .03 * Math.exp(-t / .03)
      turn += hz * waver / SOUND_RATE
      const loud = Math.min(1, t / .03) * Math.min(1, (last - t) / (end ? .5 : .06))
      // a saw, duller as it is softer
      dull += ((2 * (turn % 1) - 1) * loud - dull) * (.06 + .12 * loud)
      soft += (dull - soft) * .2
      out[i] += soft
    }
  }
  return finish(out, .33)
}

export const makeSound = (id: MadeSound): Float32Array => ({ ding, drums, applause, fail })[id]()

/** samples as a WAV file, one channel, 16 bits */
export function wav(pcm: Float32Array, rate = SOUND_RATE) {
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2)), text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true)
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, pcm.length * 2, true)
  pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true))
  return new Blob([out.buffer], { type: 'audio/wav' })
}
