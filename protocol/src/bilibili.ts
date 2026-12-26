// What the desktop app and the Stage editor say to each other about a Bilibili live room's chat and the streamer's own
// Bilibili sign-in. Both live in the app (desktop/src/bilibili.ts): a page can't open Bilibili's chat with a cookie, and
// the sign-in never reaches the page. The editor's side is stage/src/chat/bilibili.ts and stage/src/BilibiliAccount.tsx.

/** a sign-in by QR code as it goes: `link` is what the code holds, for Bilibili's phone app to scan */
export type BilibiliLogin =
  | { step: 'starting' }
  | { step: 'waiting'; link: string }
  | { step: 'scanned' }
  | { step: 'expired' }
  | { step: 'failed'; why: 'network' | 'refused' }

export type BilibiliState = {
  /** who is signed in, by name ('' when Bilibili didn't say) */
  account: { name: string } | null
  /** the sign-in is kept, encrypted, for the next start (false: this computer has no system encryption for it) */
  kept: boolean
  /** Bilibili ended the sign-in (it ran out, or was ended elsewhere), and it was forgotten here */
  ended: boolean
  login: BilibiliLogin | null
}

/** why a room isn't connected while it is tried again: the network, Bilibili turning requests away for now, or the chat
 *  server refusing, not answering or going silent */
export type BilibiliTrouble = 'network' | 'limited' | 'server'

export type BilibiliRoomEvent =
  | { type: 'connecting' }
  | { type: 'on' }
  | { type: 'retrying'; why: BilibiliTrouble }
  /** there is no such room: not tried again */
  | { type: 'no-room' }
  | { type: 'said'; user: string; text: string; id?: string }
  /** a paid gift or a paid message, by its price in 电池 (10 to the yuan) */
  | { type: 'paid'; user: string; batteries: number; id?: string }
  /** a 大航海 membership bought or renewed (舰长, 提督, 总督) */
  | { type: 'guard'; user: string; id?: string }

/** a room's number as typed or pasted: the number, or the room's address (live.bilibili.com/123) */
export function readBilibiliRoom(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null
  const text = value.trim()
  const number = /^\d+$/.test(text) ? text : /^(?:https?:\/\/)?live\.bilibili\.com\/(?:[a-z0-9]+\/)?(\d+)\/?(?:[?#].*)?$/i.exec(text)?.[1]
  return number && /^0*[1-9]\d{0,11}$/.test(number) ? number.replace(/^0+/, '') : null
}
