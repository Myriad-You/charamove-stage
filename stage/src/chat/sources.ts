// The platforms a live room's chat can come from (chat/source.ts).
import type { ChatSource } from './source'
import { bilibili } from './bilibili'
import { blivechat } from './blivechat'
import { twitch } from './twitch'

export const SOURCES = { twitch, bilibili, blivechat } satisfies Record<string, ChatSource>
export type SourceId = keyof typeof SOURCES
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[]
