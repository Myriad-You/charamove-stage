// The character formats, and what each can do: the one place that says so. The rest of Stage asks what a character's
// format does (`can(format).expressions`), not which it is, so another format is its line here, its body in
// bodies/index.ts, and its files read in library.ts and modelCheck.ts. It imports nothing:
// the co-stream relay's tests read it with no packages of Stage's installed.

export type Format = 'livliv' | 'vrm' | 'png' | 'figure'

export type FormatCaps = {
  /** what it is called beside a character's name in the library (shown through tr); null: not said (Stage's own
   *  format) */
  label: string | null
  /** it draws with WebGL, of which a page has only so many (contexts.ts); else in 2D */
  webgl: boolean
  /** it has expressions to show, with a strength; else only its moves */
  expressions: boolean
  /** it can be framed by its head rather than whole */
  headShot: boolean
  /** it can be drawn with hard pixels */
  pixelated: boolean
  /** a tracked parameter (the player's TRACKING_PARAMETERS) moves something in it */
  tracks(parameter: string): boolean
}

const all = () => true
const PNG_TRACKED = ['angleX', 'angleY', 'angleZ', 'eyeLOpen', 'eyeROpen', 'mouthOpen', 'bodyX']
export const FORMATS: Record<Format, FormatCaps> = {
  livliv: { label: null, webgl: true, expressions: true, headShot: true, pixelated: false, tracks: all },
  vrm: { label: 'VRM', webgl: true, expressions: true, headShot: false, pixelated: false, tracks: (key) => key !== 'browLY' && key !== 'browRY' },
  png: { label: '立绘', webgl: false, expressions: false, headShot: false, pixelated: true, tracks: (key) => PNG_TRACKED.includes(key) },
  figure: { label: '2.5D 形象', webgl: true, expressions: true, headShot: false, pixelated: false, tracks: all },
}
export const can = (format: Format) => FORMATS[format]
export const isFormat = (value: unknown): value is Format => typeof value === 'string' && Object.hasOwn(FORMATS, value)
