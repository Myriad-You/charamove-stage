// How what viewers give is said in the 观众投喂 settings while rooms of several platforms are read at once: one rule covers
// them all (a Bit and a 电池 are worth about the same), named in each platform's words.
import { tr } from '../i18n'
import type { Room } from '../danmaku'
import type { ChatSource, GivingWords } from './source'
import { SOURCES, type SourceId } from './sources'

/** the platforms whose rooms are being read */
export const roomsOn = (rooms: Record<SourceId, Room>) => (Object.keys(rooms) as SourceId[]).filter((id) => rooms[id].status === 'on')

/** the words of the platforms being read, each once; while none is, those of the one being set up */
export function givingOf(rooms: Record<SourceId, Room>, chosen: SourceId): GivingWords[] {
  const on = roomsOn(rooms)
  return [...new Set((on.length ? on : [chosen]).map((id) => SOURCES[id].giving))]
}
/** the same thing in each one's words, side by side; left out where a platform has none */
export const inWords = (words: GivingWords[], pick: (words: GivingWords) => string | undefined, ...values: (string | number)[]) =>
  words.map(pick).filter((text) => text !== undefined).map((text) => tr(text, ...values)).join(' / ')

/** the rooms being read, as a person names them: one with its room, several by platform */
export function roomsRead(rooms: Record<SourceId, Room>): string {
  const on = roomsOn(rooms), name = (id: SourceId) => (SOURCES[id] as ChatSource).name
  return on.length === 1 ? `${name(on[0])} ${rooms[on[0]].channel}` : on.map(name).join(' + ')
}
