import { tr } from './i18n'
import { useSyncExternalStore } from 'react'
import { AudienceInbox } from './audience'
import { SOURCE_IDS, SOURCES, type SourceId } from './chat/sources'
import type { ChatSource, GivenBody } from './chat/source'
// The live room's chat, whatever platform it comes from (chat/): how the connection goes, the viewers' lines and what
// they give, cleaned, without repeats and blocked viewers, told to whoever listens.
export type Chat = { id: string; user: string; text: string; from: SourceId | 'test'; at: number }
export type ChatStatus = 'off' | 'connecting' | 'on' | 'error'
/** one platform's room: how its connection goes; channel: the room read, or read last */
export type Room = { status: ChatStatus; channel: string; error: string }
/** rooms: every platform's, each connected and left by itself; status: theirs together (on while any is on); source: the
 *  platform chosen last, whose room is being set up */
type State = { rooms: Record<SourceId, Room>; status: ChatStatus; source: SourceId; recent: Chat[]; blocked: string[] }
const BLOCKED = 'livliv-stage:blocked-viewers', CHOSEN = 'livliv-stage:chat-source'
const kept = (key: string) => { try { return localStorage.getItem(key) || '' } catch { return '' } }
function blockedNames(): string[] { try { const names: unknown = JSON.parse(kept(BLOCKED) || '[]'); return Array.isArray(names) ? names.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } }
const roomOf = (id: SourceId) => { const { key }: ChatSource = SOURCES[id]; return key ? kept(key) : '' }
const first = SOURCE_IDS.find((id) => id === kept(CHOSEN)) ?? 'twitch'
const rooms = Object.fromEntries(SOURCE_IDS.map((id) => [id, { status: 'off', channel: roomOf(id), error: '' }])) as Record<SourceId, Room>
let state: State = { rooms, status: 'off', source: first, recent: [], blocked: blockedNames() }
const subs = new Set<() => void>()
const set = (change: Partial<State>) => { state = { ...state, ...change }; subs.forEach((f) => f()) }
const together = (all: Room[]): ChatStatus => (['on', 'connecting', 'error'] as const).find((status) => all.some((room) => room.status === status)) ?? 'off'
function setRoom(id: SourceId, change: Partial<Room>) {
  const rooms = { ...state.rooms, [id]: { ...state.rooms[id], ...change } }
  set({ rooms, status: together(Object.values(rooms)) })
}
export const useChat = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const chatState = () => state
/** told each time the connection or its viewers change */
export const onChatState = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const audienceListeners = new Set<(c: Chat) => void>()
export const onAudienceMessage = (f: (c: Chat) => void) => { audienceListeners.add(f); return () => { audienceListeners.delete(f) } }
/** what a viewer gave rather than said (throws.ts counts them): Bits cheered in chat, a subscription (new, renewed or
 *  with Prime), or subscriptions given to others, a bundle counted once. They come apart from the chat lines: no text
 *  filter drops one (a renewal without a message, a cheer with a link), and the blocked viewers' still don't count */
export type AudienceEvent = { id: string; user: string; from: Chat['from'] } & GivenBody
const eventListeners = new Set<(e: AudienceEvent) => void>()
export const onAudienceEvent = (f: (e: AudienceEvent) => void) => { eventListeners.add(f); return () => { eventListeners.delete(f) } }
/** what came in lately, by platform and then its own id: two platforms may number theirs alike */
const seenMessages = new Map<string, number>()
const listeners = new Set<(c: Chat) => void>()
export const onChat = (f: (c: Chat) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const isBlocked = (user: string) => state.blocked.includes(user.toLowerCase())
export function blockUser(user: string) {
  const key = user.toLowerCase(), blocked = state.blocked.includes(key) ? state.blocked.filter((x) => x !== key) : [...state.blocked, key]
  try { localStorage.setItem(BLOCKED, JSON.stringify(blocked)) } catch { /* the current session still applies it */ }
  set({ blocked, recent: state.recent.filter((c) => !blocked.includes(c.user.toLowerCase())) })
}
export function clean(text: string): string | null {
  const value = text.replace(/\s+/g, ' ').trim()
  if (!value || value.normalize('NFKC').startsWith('!') || /https?:\/\/|www\.|\.(com|cn|tv|gg)\b/i.test(value)) return null
  return [...value].slice(0, 80).join('')
}
const incoming = new AudienceInbox<Chat>()
const idOf = (from: Chat['from'], id = Math.random().toString(36).slice(2, 10)) => `${from}:${id}`
function arrive(user: string, text: string, from: Chat['from'], own?: string) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众")
  const raw = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500), now = Date.now(), id = idOf(from, own)
  if (!raw || isBlocked(name) || /https?:\/\/|www\.|\.(com|cn|tv|gg)\b/i.test(raw)) return
  for (const [key, at] of seenMessages) if (now - at >= 60_000) seenMessages.delete(key)
  if (seenMessages.has(id)) return
  seenMessages.set(id, now)
  if (seenMessages.size > 1000) seenMessages.delete(seenMessages.keys().next().value!)
  const message: Chat = { id, user: name, text: raw, from, at: now }
  audienceListeners.forEach((f) => f(message))
  set({ recent: [...state.recent, { ...message, text: [...raw].slice(0, 80).join('') }].slice(-40) })
  const value = clean(raw)
  if (!value) return
  const aiMessage = { ...message, text: value }
  if (incoming.push(aiMessage)) listeners.forEach((f) => f(aiMessage))
}
export const simulate = (user: string, text: string) => arrive(user || tr("测试观众"), text, 'test')
function given(user: string, body: GivenBody, from: Chat['from'], own?: string) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众"), now = Date.now(), id = idOf(from, own), key = 'event:' + id
  if (isBlocked(name) || seenMessages.has(key)) return
  for (const [k, at] of seenMessages) if (now - at >= 60_000) seenMessages.delete(k)
  seenMessages.set(key, now)
  const event = { id, user: name, from, ...body } as AudienceEvent
  eventListeners.forEach((f) => f(event))
}
/** a pretend cheer, subscription or gift (the settings' 试一下), counted as a real one */
export const simulateEvent = (body: GivenBody) => given(tr("测试观众"), body, 'test')

const open = new Map<SourceId, () => void>()
/** the platform whose room is set up; the rooms being read stay as they are */
export function chooseSource(source: SourceId) {
  if (source === state.source) return
  try { localStorage.setItem(CHOSEN, source) } catch { /* chosen for this session */ }
  set({ source })
}
const platform = (id: SourceId) => { const { aside }: ChatSource = SOURCES[id]; return aside ?? id }
/** the other way into the same platform, while it is in use: connecting here leaves it */
export const inPlaceOf = (source: SourceId, rooms: State['rooms']) =>
  (Object.keys(rooms) as SourceId[]).find((id) => id !== source && ['on', 'connecting'].includes(rooms[id].status) && platform(id) === platform(source))
/** reads a platform's room (what was typed or pasted: a name, an address) beside the others', in place of the one read
 *  there now */
export function connect(source: SourceId, typed: string) {
  disconnect(source)
  const { key, room: read, wrong, open: start }: ChatSource = SOURCES[source], room = read(typed)
  if (room === null) { setRoom(source, { status: 'error', error: tr(wrong ?? '') }); return }
  const other = inPlaceOf(source, state.rooms)
  if (other) disconnect(other)
  try { if (key) localStorage.setItem(key, room); localStorage.setItem(CHOSEN, source) } catch { /* this connection still works */ }
  set({ source })
  setRoom(source, { status: 'connecting', channel: room, error: '' })
  const close = start(room, {
    on: (room) => setRoom(source, { status: 'on', error: '', ...(room ? { channel: room } : {}) }),
    trouble: (error) => setRoom(source, { error }),
    retrying: (error) => setRoom(source, { status: 'connecting', error }),
    failed: (error) => { leave(source); setRoom(source, { status: 'error', error }) },
    said: (user, text, id) => arrive(user, text, source, id),
    given: (user, what, id) => given(user, what, source, id),
  })
  // one that gave up as it was opened is left already
  if (state.rooms[source].status === 'error') close(); else open.set(source, close)
}
export const connectTwitch = (channel: string) => connect('twitch', channel)
function leave(source: SourceId) { const close = open.get(source); open.delete(source); close?.() }
/** leaves one platform's room, or all of them; what the others' viewers said stays */
export function disconnect(source?: SourceId) {
  if (!source) { for (const id of Object.keys(state.rooms) as SourceId[]) disconnect(id); incoming.clear(); seenMessages.clear(); return }
  leave(source); incoming.forget(source)
  for (const key of seenMessages.keys()) if (key.startsWith(`${source}:`) || key.startsWith(`event:${source}:`)) seenMessages.delete(key)
  if (state.rooms[source]) setRoom(source, { status: 'off', error: '' })
}
