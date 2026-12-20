// What the desktop app and the Stage editor say to each other about blivechat, a program Bilibili streamers run beside
// their stream: it connects through Bilibili's open platform with the streamer's identity code (身份码), and gives its
// plugins what comes in. Stage is one of its plugins (desktop/src/blivechat.ts); the editor's side is
// stage/src/chat/blivechat.ts and stage/src/BlivechatSetup.tsx.
import type { BilibiliRoomEvent } from './bilibili'

export type BlivechatState = {
  /** the blivechat whose plugin folder Stage's plugin was put in, or null */
  folder: string | null
  /** why the folder just chosen wasn't taken: it isn't blivechat's, or can't be written to */
  error: 'not-blivechat' | 'not-written' | null
}

export type BlivechatEvent =
  | Extract<BilibiliRoomEvent, { type: 'said' | 'paid' | 'guard' }>
  /** reading the room blivechat has open */
  | { type: 'on'; room: string }
  /** nothing comes in yet, looked for again by itself: blivechat isn't running (or its plugin is off), it has no room
   *  open that it passes on, or it couldn't get into its room */
  | { type: 'waiting'; why: 'closed' | 'no-room' | 'room-failed' }
