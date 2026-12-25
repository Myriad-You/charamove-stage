// A Charamove figure's words for the pose every character on the stage shares (the player's Params and expression weights):
// what the driver of @myriad-you/figure-player is set to for them, which expressions a package has the drawings for, and
// where a figure sits in its canvas. Pure: test/figure.test.ts.
import type { Anime25DDriver } from '@myriad-you/figure-player'
import { facePose } from '@myriad-you/figure-player/contract'
import type { BodyExpression, Pose } from '@livliv-dev/player/body'

type NumberKey = { [K in keyof Anime25DDriver]: Anime25DDriver[K] extends number ? K : never }[keyof Anime25DDriver]
export type DriverPatch = Partial<Record<NumberKey, number>>

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** the contract's body controls as driver values. Both tell left and right by the picture; only the gaze's up is the
 *  driver's minus (it looks down the picture) */
const CONTROLS: Record<string, [NumberKey, number]> = {
  headTurn: ['headYaw', 1], headNod: ['headPitch', 1], headTilt: ['headRoll', 1],
  torsoTurn: ['torsoTurn', 1], torsoLean: ['bodyLean', 1], torsoRise: ['bodyLift', 1], torsoPitch: ['bodyPitch', 1],
  gazeHorizontal: ['gazeX', 1], gazeVertical: ['gazeY', -1],
  eyeOpenLeft: ['lidL', 1], eyeOpenRight: ['lidR', 1], eyeSmile: ['eyeSmile', 1], eyeWide: ['eyeWide', 1],
  browLift: ['browLift', 1], browTiltLeft: ['browTiltL', 1], browTiltRight: ['browTiltR', 1],
  mouthSmile: ['lipCurve', 1], mouthOpen: ['jaw', 1], mouthRound: ['mouthRound', 1],
  musicNotes: ['accentNotes', 1], questionMark: ['accentQuestion', 1], sleepZ: ['accentSleep', 1], sparkles: ['accentSparkle', 1], blush: ['accentBlush', 1],
}
/** a face of the performance contract as driver values */
export function faceDriver(face: string): DriverPatch {
  const out: DriverPatch = {}
  for (const [control, value] of Object.entries(facePose(face)?.targets ?? {})) {
    const to = CONTROLS[control]
    if (to && typeof value === 'number') out[to[0]] = value * to[1]
  }
  return out
}

type Face = BodyExpression & { driver: DriverPatch; needs?: string }
const face = (id: string, zh: string, hant: string, en: string, ja: string, driver: DriverPatch, needs?: string): Face =>
  ({ id, label: en, labels: { zh, 'zh-Hant': hant, en, ja }, driver, ...(needs ? { needs } : {}) })

/** What a figure's expression list offers, by the ids the reactions look for (reactions.ts ALIASES) where there is one.
 *  `needs`: the role of the drawing an expression is nothing without */
const FACES: Face[] = [
  face('content', '满足', '滿足', 'Content', '満足', faceDriver('content')),
  face('tender', '温柔', '溫柔', 'Tender', 'やさしい', faceDriver('tender')),
  face('shy', '害羞', '害羞', 'Shy', '照れ', { ...faceDriver('shy'), accentBlush: 0.65 }),
  face('angry', '生气', '生氣', 'Angry', '怒り', { anger: 1, browLift: -0.4, browTiltL: -0.65, browTiltR: 0.65, lipCurve: -0.65, lidL: 0.85, lidR: 0.85 }),
  face('sad', '难过', '難過', 'Sad', '悲しい', { ...faceDriver('worried'), headPitch: -0.5, gazeX: 0, gazeY: 0.5 }),
  face('cry', '哭', '哭', 'Crying', '泣く', { eyeCry: 1 }, 'eye-cry'),
  face('surprised', '惊讶', '驚訝', 'Surprised', '驚き', faceDriver('surprised')),
  face('confused', '疑惑', '疑惑', 'Confused', '困惑', faceDriver('puzzled')),
  face('laugh', '大笑', '大笑', 'Laughing', '大笑い', { maniac: 1 }, 'mouth-maniac'),
  face('proud', '得意', '得意', 'Proud', '得意', faceDriver('smug')),
  face('teasing', '坏笑', '壞笑', 'Teasing', 'いたずら', faceDriver('teasing')),
  face('pout', '赌气', '賭氣', 'Pouting', 'ふくれる', faceDriver('pout')),
  face('focused', '专注', '專注', 'Focused', '集中', faceDriver('focused')),
  face('dreamy', '出神', '出神', 'Dreamy', 'うっとり', faceDriver('dreamy')),
  face('sleepy', '困', '睏', 'Sleepy', '眠い', faceDriver('sleepy')),
  face('excited', '兴奋', '興奮', 'Excited', 'わくわく', faceDriver('excited')),
  face('humming', '哼歌', '哼歌', 'Humming', '鼻歌', faceDriver('humming'), 'accent-music-notes'),
  face('speechless', '无语', '無語', 'Speechless', '呆れ', { speechless: 1 }, 'speechless-sweat'),
  face('silly', '搞怪', '搞怪', 'Silly', 'おどけ', { silly: 1 }, 'eye-silly-white'),
  face('lovestruck', '花痴', '花痴', 'Lovestruck', 'メロメロ', { lovestruck: 1 }, 'lovestruck-heart'),
  face('dizzy', '头晕', '頭暈', 'Dizzy', '目が回る', { eyeDizzy: 1 }, 'eye-dizzy'),
]
/** the arms a figure may be drawn with beside its own (the player's armVariantGestures) */
const GESTURES: Record<string, { name: [string, string, string, string]; L: NumberKey; R: NumberKey }> = {
  wave: { name: ['挥手', '揮手', 'Wave', '手を振る'], L: 'handWaveL', R: 'handWaveR' },
  point: { name: ['指一指', '指一指', 'Point', '指さす'], L: 'handPointL', R: 'handPointR' },
  chest: { name: ['手放胸口', '手放胸口', 'Hand on chest', '胸に手'], L: 'handChestL', R: 'handChestR' },
  chin: { name: ['托下巴', '托下巴', 'Hand on chin', 'あごに手'], L: 'handChinL', R: 'handChinR' },
}

export type FigureExpressions = { list: BodyExpression[]; drivers: Map<string, DriverPatch> }
/** the expressions a package can show: the faces it has the drawings for, and a raised arm for each gesture drawn (the
 *  picture's right one where both are) */
export function figureExpressions(roles: ReadonlySet<string>, gestures: Readonly<Record<'L' | 'R', readonly string[]>>): FigureExpressions {
  const list: BodyExpression[] = [], drivers = new Map<string, DriverPatch>()
  const add = ({ id, label, labels }: BodyExpression, driver: DriverPatch) => { list.push({ id, label, labels }); drivers.set(id, driver) }
  for (const f of FACES) if (!f.needs || roles.has(f.needs)) add(f, f.driver)
  for (const [id, g] of Object.entries(GESTURES)) {
    const side = gestures.R.includes(id) ? 'R' : gestures.L.includes(id) ? 'L' : null
    if (!side) continue
    const [zh, hant, en, ja] = g.name
    add({ id, label: en, labels: { zh, 'zh-Hant': hant, en, ja } }, { [g[side]]: 1 })
  }
  return { list, drivers }
}

/** an arm is up above half its driver: an expression shown at part of its strength raises it all the same */
const ARM = /^hand(Wave|Point|Chest|Chin)[LR]$/
const ARM_FROM = 0.3

/** The driver for a pose. Every value is written every frame, so nothing of the frame before is left over */
export function driverOf({ params: P, expr }: Pick<Pose, 'params' | 'expr'>, drivers: ReadonlyMap<string, DriverPatch>): DriverPatch {
  const out: DriverPatch = {
    headYaw: P.angleX / 30, headPitch: P.angleY / 30, headRoll: P.angleZ / 30,
    torsoTurn: P.bodyX / 10, bodyLean: P.bodyZ / 10, bodyLift: 0, bodyPitch: 0,
    gazeX: P.eyeBallX, gazeY: -P.eyeBallY, lidL: P.eyeLOpen, lidR: P.eyeROpen,
    browLift: (P.browLY + P.browRY) / 2, browTiltL: 0, browTiltR: 0,
    jaw: P.mouthOpen, mouthWide: Math.max(0, P.vowel) * 0.8, mouthRound: Math.max(0, -P.vowel) * 0.8,
    lipCurve: P.smile * 0.7, eyeSmile: P.smile * 0.45, eyeWide: 0,
    anger: 0, speechless: 0, maniac: 0, silly: 0, lovestruck: 0, eyeCry: 0, eyeDizzy: 0,
    accentNotes: 0, accentQuestion: 0, accentSleep: 0, accentSparkle: 0, accentBlush: 0,
    handWaveL: 0, handPointL: 0, handChestL: 0, handChinL: 0, handWaveR: 0, handPointR: 0, handChestR: 0, handChinR: 0,
  }
  for (const [id, weight] of Object.entries(expr)) {
    const w = clamp(weight, 0, 1), driver = drivers.get(id)
    if (!driver || !w) continue
    for (const [k, v] of Object.entries(driver) as [NumberKey, number][]) {
      const from = out[k] ?? 0
      if (ARM.test(k)) out[k] = w >= ARM_FROM ? 1 : from
      // the lids close by the expression's share of what they are open, so a blink still shuts them
      else if (k === 'lidL' || k === 'lidR') out[k] = from * (1 + (v - 1) * w)
      // a mouth already open for a word isn't opened again
      else if (k === 'jaw' || k === 'mouthRound') out[k] = Math.max(from, v * w)
      else out[k] = from + v * w
    }
  }
  return out
}

/** where a figure's picture is drawn in a canvas of w × h: whole, standing on the canvas's bottom edge (a half-body
 *  figure is cut off there), moved and scaled as the pose says */
export type Placement = { x: number; y: number; w: number; h: number; scale: number }
export function placeFigure(picture: { width: number; height: number }, w: number, h: number, move: Pose['move']): Placement {
  const scale = Math.min(w / picture.width, h / picture.height) * move.s
  const dw = picture.width * scale, dh = picture.height * scale
  return { x: (w - dw) / 2 + move.x * w * 0.5, y: h - dh - move.y * h * 0.5, w: dw, h: dh, scale }
}

/** x' = a x - b y + c, y' = b x + a y + d: the turn, scale and shift that best takes one list of points (x, y, x, y, …)
 *  to another */
export type Similarity = { a: number; b: number; c: number; d: number }
/** which of a drawing's `n` points tell where it went: `most` of them, spread by the golden ratio. A drawing's points
 *  come row by row, and every so-many-th would fall on the same few columns of some, to one side of a face that turns */
export function spread(n: number, most = 512): number[] {
  return n <= most ? Array.from({ length: n }, (_, i) => i) : Array.from({ length: most }, (_, k) => Math.floor((k + .5) * .6180339887498949 % 1 * n))
}
export function similarity(from: ArrayLike<number>, to: ArrayLike<number>): Similarity | null {
  const n = Math.min(from.length, to.length) >> 1
  if (n < 2) return null
  let fx = 0, fy = 0, tx = 0, ty = 0
  for (let i = 0; i < n; i++) { fx += from[2 * i]; fy += from[2 * i + 1]; tx += to[2 * i]; ty += to[2 * i + 1] }
  fx /= n; fy /= n; tx /= n; ty /= n
  let size = 0, dot = 0, cross = 0
  for (let i = 0; i < n; i++) {
    const x = from[2 * i] - fx, y = from[2 * i + 1] - fy, u = to[2 * i] - tx, v = to[2 * i + 1] - ty
    size += x * x + y * y; dot += x * u + y * v; cross += x * v - y * u
  }
  if (!(size > 1e-9)) return null
  const a = dot / size, b = cross / size
  return { a, b, c: tx - a * fx + b * fy, d: ty - b * fx - a * fy }
}
export const through = (m: Similarity, x: number, y: number): [number, number] => [m.a * x - m.b * y + m.c, m.b * x + m.a * y + m.d]
