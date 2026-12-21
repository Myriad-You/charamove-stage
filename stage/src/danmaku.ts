import { tr } from './i18n'
import { useSyncExternalStore } from 'react'
import { AudienceInbox } from './audience'
import { SOURCE_IDS, SOURCES, type SourceId } from './chat/sources'
import type { ChatSource, GivenBody } from './chat/source'
// The live room's chat, whatever platform it comes from (chat/): how the connection goes, the viewers' lines and what
// they give, cleaned, without repeats and blocked viewers, told to whoever listens.
export type Chat = { id: string; user: string; text: string; from: SourceId | 'test'; at: number }
export type ChatStatus = 'off' | 'connecting' | 'on' | 'error'
/** source: the platform read, or read last; channel: its room */
type State = { status: ChatStatus; source: SourceId; channel: string; error: string; recent: Chat[]; blocked: string[] }
const BLOCKED = 'livliv-stage:blocked-viewers', CHOSEN = 'livliv-stage:chat-source'
const kept = (key: string) => { try { return localStorage.getItem(key) || '' } catch { return '' } }
function blockedNames(): string[] { try { const names: unknown = JSON.parse(kept(BLOCKED) || '[]'); return Array.isArray(names) ? names.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } }
const roomOf = (id: SourceId) => { const { key }: ChatSource = SOURCES[id]; return key ? kept(key) : '' }
const first = SOURCE_IDS.find((id) => id === kept(CHOSEN)) ?? 'twitch'
let state: State = { status: 'off', source: first, channel: roomOf(first), error: '', recent: [], blocked: blockedNames() }
const subs = new Set<() => void>()
const set = (change: Partial<State>) => { state = { ...state, ...change }; subs.forEach((f) => f()) }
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
function arrive(user: string, text: string, from: Chat['from'], id = Math.random().toString(36).slice(2, 10)) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众")
  const raw = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500), now = Date.now()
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
function given(user: string, body: GivenBody, from: Chat['from'], id = Math.random().toString(36).slice(2, 10)) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众"), now = Date.now(), key = 'event:' + id
  if (isBlocked(name) || seenMessages.has(key)) return
  for (const [k, at] of seenMessages) if (now - at >= 60_000) seenMessages.delete(k)
  seenMessages.set(key, now)
  const event = { id, user: name, from, ...body } as AudienceEvent
  eventListeners.forEach((f) => f(event))
}
/** a pretend cheer, subscription or gift (the settings' 试一下), counted as a real one */
export const simulateEvent = (body: GivenBody) => given(tr("测试观众"), body, 'test')

let close = () => {}
/** the platform to read, with its room as it was last; not while a room is being read */
export function chooseSource(source: SourceId) {
  if (source === state.source || state.status === 'on' || state.status === 'connecting') return
  try { localStorage.setItem(CHOSEN, source) } catch { /* chosen for this session */ }
  set({ status: 'off', source, channel: roomOf(source), error: '' })
}
/** reads a room's chat (what was typed or pasted: a name, an address), in place of the one read now */
export function connect(source: SourceId, typed: string) {
  disconnect()
  const { key, room: read, wrong, open }: ChatSource = SOURCES[source], room = read(typed)
  if (room === null) { set({ status: 'error', error: tr(wrong ?? '') }); return }
  try { if (key) localStorage.setItem(key, room); localStorage.setItem(CHOSEN, source) } catch { /* this connection still works */ }
  set({ status: 'connecting', source, channel: room, error: '' })
  close = open(room, {
    on: (room) => set({ status: 'on', error: '', ...(room ? { channel: room } : {}) }),
    trouble: (error) => set({ error }),
    retrying: (error) => set({ status: 'connecting', error }),
    failed: (error) => { close(); close = () => {}; set({ status: 'error', error }) },
    said: (user, text, id) => arrive(user, text, source, id),
    given: (user, what, id) => given(user, what, source, id),
  })
}
export const connectTwitch = (channel: string) => connect('twitch', channel)
export function disconnect() {
  close(); close = () => {}
  incoming.clear(); seenMessages.clear()
  set({ status: 'off', error: '' })
}
