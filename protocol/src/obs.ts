// What the desktop app and the Stage editor say to each other about OBS, through the WebSocket server OBS has built in
// (desktop/src/obs.ts; the editor's side is stage/src/obs.ts and stage/src/ObsLink.tsx). The password goes one way: the
// page gives it when it is typed and is never told it again.

export type ObsStream = {
  state: 'off' | 'starting' | 'live' | 'reconnecting' | 'stopping'
  /** how long it has been live, in milliseconds, and the share of frames that didn't get out (0–1) */
  time: number
  dropped: number
  /** the last start didn't get on air (no stream key in OBS, or the platform refused) */
  failed: boolean
}
export type ObsState = {
  /** host:port; OBS's own on this computer unless the streamer typed another */
  address: string
  /** a password is kept for that address; false: it has to be typed again (or OBS asks for none) */
  password: boolean
  /** waiting: OBS isn't there (closed, or its server is off), looked for again by itself; password: it wants one, or
   *  another; refused: it can't be talked to (an OBS whose protocol is another) */
  status: 'off' | 'connecting' | 'waiting' | 'on' | 'password' | 'refused'
  version: string
  /** its scenes in its own order, the one on air, and the one Stage made there */
  scenes: string[]
  scene: string
  own: string | null
  stream: ObsStream
}
export type ObsSetup =
  /** sound: with: the capture of the window brings it; made: a source of its own; already: OBS takes the whole
   *  computer's sound, ours would double it; manual: this OBS can't, the streamer has to add it */
  | { ok: true; scene: string; sound: 'with' | 'made' | 'already' | 'manual' }
  /** unsupported: this OBS has no window capture Stage knows; elsewhere: it runs on another computer, which can't see
   *  Stage's window; no-window: the output window isn't open; failed: OBS refused or went away */
  | { ok: false; why: 'unsupported' | 'elsewhere' | 'no-window' | 'failed' }

export const OBS_ADDRESS = '127.0.0.1:4455'
/** what was typed for an address: a host with a port or without (OBS's usual one), or null */
export function readObsAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/^wss?:\/\//i, '').replace(/\/$/, '')
  if (!text) return OBS_ADDRESS
  const m = /^(\[[0-9a-f:]+\]|[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(text), port = m?.[2] ? +m[2] : 4455
  return m && port > 0 && port < 65536 ? `${m[1].toLowerCase()}:${port}` : null
}
export const onThisComputer = (address: string) => /^(127\.\d+\.\d+\.\d+|localhost|\[::1\]):\d+$/.test(address)
