// Where a live room's chat comes from. A source knows one platform: what its room is called, how to connect, and how to
// read what comes in. It tells danmaku.ts through a sink, in the same words whatever the platform: how the connection
// goes, what a viewer said, what a viewer gave. Names cleaned, repeats and blocked viewers dropped, who hears of it:
// danmaku.ts does that for all of them. Another platform is another file here and its line in chat/sources.ts.

/** what a viewer gave rather than said: Bits cheered, a subscription (new, renewed or with Prime), or subscriptions
 *  given to others, a bundle counted once */
export type GivenBody = { kind: 'cheer'; bits: number } | { kind: 'sub' } | { kind: 'gift'; count: number }

export interface ChatSink {
  /** connected: the room's chat comes in from now on */
  on(): void
  /** something went wrong, and the source goes on trying */
  trouble(error: string): void
  /** not connected, and being tried again by itself */
  retrying(error: string): void
  /** what a viewer said, as the platform gave it; id: the platform's own for the message, when it has one */
  said(user: string, text: string, id?: string): void
  given(user: string, what: GivenBody, id?: string): void
}

export interface ChatSource {
  /** the platform's name, as people know it (it isn't translated) */
  name: string
  /** localStorage: the room read last (listed in core/prefs.ts) */
  key: string
  /** what to type to choose a room, said where it is typed, and what to say when it can't be one */
  ask: string
  wrong: string
  /** the room's public address, without https:// */
  address(room: string): string
  /** the room meant by what was typed or pasted (a name, an address), or null when it can't be one */
  room(typed: string): string | null
  /** connects, and stays connected through drops until the function returned is called; nothing is told after that */
  open(room: string, sink: ChatSink): () => void
}
