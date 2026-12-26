// Where a live room's chat comes from. A source knows one platform: what its room is called, how to connect, and how to
// read what comes in. It tells danmaku.ts through a sink, in the same words whatever the platform: how the connection
// goes, what a viewer said, what a viewer gave. Names cleaned, repeats and blocked viewers dropped, who hears of it:
// danmaku.ts does that for all of them. Another platform is another file here and its line in chat/sources.ts.

/** what a viewer gave rather than said: something paid by amount, in the platform's own small unit (Bits cheered; a gift
 *  or paid message's 电池), a subscription or membership (new, renewed or with Prime), or subscriptions given to others,
 *  a bundle counted once */
export type GivenBody = { kind: 'cheer'; bits: number } | { kind: 'sub' } | { kind: 'gift'; count: number }

/** those in the platform's words, as the 观众投喂 settings say them (each a key of locales/messages.ts): its name, the
 *  rule as viewers are told it, and what 试一下 says */
type Giving = { name: string; rule: string; tried: string }
export interface GivingWords {
  /** what makes a prop fly, and what to do while not connected */
  about: string
  first: string
  /** each: how the amount is asked for */
  cheer: Giving & { each: string }
  sub: Giving
  /** null: nobody gives others a subscription there */
  gift: Giving | null
}

export interface ChatSink {
  /** connected: the room's chat comes in from now on; room: which one, when it was chosen elsewhere */
  on(room?: string): void
  /** something went wrong, and the source goes on trying */
  trouble(error: string): void
  /** not connected, and being tried again by itself */
  retrying(error: string): void
  /** can't be connected, and isn't tried again: no such room */
  failed(error: string): void
  /** what a viewer said, as the platform gave it; id: the platform's own for the message, when it has one */
  said(user: string, text: string, id?: string): void
  given(user: string, what: GivenBody, id?: string): void
}

export interface ChatSource {
  /** the platform's name, as people know it (it isn't translated) */
  name: string
  /** localStorage: the room read last (listed in core/prefs.ts); this, ask and wrong are absent when the room isn't chosen
   *  here but in another program */
  key?: string
  /** what to type to choose a room, said where it is typed, and what to say when it can't be one */
  ask?: string
  wrong?: string
  /** another way to a platform listed already (its id in chat/sources.ts): offered only where it can be read, and read
   *  instead of it, never beside it: the same room would count twice */
  aside?: string
  /** why it can't be read here (a key of locales/messages.ts), or null; absent: it can be everywhere */
  missing?(): string | null
  giving: GivingWords
  /** the room's public address, without https:// */
  address(room: string): string
  /** the room meant by what was typed or pasted (a name, an address), or null when it can't be one */
  room(typed: string): string | null
  /** connects, and stays connected through drops until the function returned is called; nothing is told after that */
  open(room: string, sink: ChatSink): () => void
}
