// Bilibili's live chat as it comes over the WebSocket its own web page uses: the packets (a 16-byte header, then JSON or
// a zlib batch of packets), what they say, and the signature the page adds to some requests. Nothing here keeps state
// or touches the network (bilibili.ts does). What comes in is the platform's to change and anyone's to send: a frame or
// a message that can't be read is skipped, never thrown on.
import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import type { BilibiliRoomEvent } from '#protocol/bilibili'

export const HEARTBEAT = 2, MESSAGE = 5, AUTH = 7, AUTH_REPLY = 8
/** the largest packet, and the largest batch once inflated */
export const MAX_PACKET = 4 * 1024 * 1024
const HEADER = 16, INFLATED = 2

export function encode(operation: number, body = ''): Buffer {
  const data = Buffer.from(body), head = Buffer.alloc(HEADER)
  head.writeUInt32BE(HEADER + data.length, 0); head.writeUInt16BE(HEADER, 4); head.writeUInt16BE(1, 6); head.writeUInt32BE(operation, 8); head.writeUInt32BE(1, 12)
  return Buffer.concat([head, data])
}

/** the packets in one message; a batch is opened one level deep, and reading stops at the first broken packet */
export function decode(data: Buffer, nested = false): { operation: number; body: Buffer }[] {
  const out: { operation: number; body: Buffer }[] = []
  for (let at = 0; data.length - at >= HEADER;) {
    const length = data.readUInt32BE(at), header = data.readUInt16BE(at + 4), version = data.readUInt16BE(at + 6), operation = data.readUInt32BE(at + 8)
    if (header < HEADER || length < header || length > data.length - at || length > MAX_PACKET) break
    const body = data.subarray(at + header, at + length)
    if (version !== INFLATED) out.push({ operation, body })
    else if (!nested) { try { out.push(...decode(inflateSync(body, { maxOutputLength: MAX_PACKET }), true)) } catch { /* a broken batch */ } }
    at += length
  }
  return out
}

type Json = Record<string, unknown>
const object = (value: unknown): Json | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : null
const string = (value: unknown) => typeof value === 'string' ? value : ''
export const json = (body: Buffer | string): Json | null => { try { return object(JSON.parse(String(body))) } catch { return null } }

/** one level of a protobuf message: each field's last number, or its last bytes; null when it isn't one */
function fields(data: Buffer): Map<number, number | Buffer> | null {
  const out = new Map<number, number | Buffer>()
  let at = 0
  const varint = () => {
    let value = 0, scale = 1
    for (let i = 0; i < 10 && at < data.length; i++) { const byte = data[at++]; value += (byte & 0x7f) * scale; if (byte < 0x80) return value; scale *= 128 }
    return null
  }
  while (at < data.length) {
    const key = varint(), number = key === null ? 0 : Math.floor(key / 8)
    if (key === null || number < 1) return null
    const kind = key % 8
    if (kind === 0) { const value = varint(); if (value === null) return null; out.set(number, value); continue }
    const size = kind === 2 ? varint() : kind === 5 ? 4 : kind === 1 ? 8 : null
    if (size === null || size > data.length - at) return null
    if (kind === 2) out.set(number, data.subarray(at, at + size))
    at += size
  }
  return out
}

/** 金瓜子, what paid gifts are priced in, to a 电池 */
export const COINS = 100
type Gift = { user: string; coins: number; id: string }
/** a gift in the older JSON, or in the newer protobuf, whose fields Bilibili doesn't publish: read as they were seen
 *  (2 and 15.2.1 the giver, 10 the gift: 5, 6 and 7 its price in 金瓜子 one way or another, 8 the currency) */
function gift(data: Json): Gift | null {
  if (typeof data.giftName === 'string') return { user: string(data.uname), coins: data.coin_type === 'gold' ? Number(data.total_coin) || 0 : 0, id: string(data.tid) }
  const inner = (from: Map<number, number | Buffer> | null, at: number) => { const value = from?.get(at); return Buffer.isBuffer(value) ? fields(value) : null }
  const text = (from: Map<number, number | Buffer> | null, at: number) => { const value = from?.get(at); return Buffer.isBuffer(value) ? value.toString('utf8') : '' }
  const all = fields(Buffer.from(string(data.pb), 'base64')), what = inner(all, 10)
  if (!what) return null
  const prices = [5, 6, 7].map((n) => what.get(n)).filter((n) => typeof n === 'number')
  return { user: text(all, 2) || text(inner(inner(all, 15), 2), 1), coins: text(what, 8) === 'gold' ? Math.max(0, ...prices) : 0, id: '' }
}

export type Viewer = Extract<BilibiliRoomEvent, { type: 'said' | 'paid' | 'guard' }>
/** something paid, by its price in 电池: none when it was free */
export function paid(user: string, batteries: number, id: string): Viewer[] {
  const whole = Math.floor(batteries)
  return user && whole >= 1 && Number.isSafeInteger(whole) ? [{ type: 'paid', user, batteries: whole, ...(id ? { id } : {}) }] : []
}
/** a paid message (醒目留言): its words, and its price in yuan */
export function superChat(user: string, text: string, yuan: number, number: string): Viewer[] {
  const id = number && 'sc-' + number
  return user ? [...(text ? [{ type: 'said' as const, user, text, ...(id ? { id } : {}) }] : []), ...paid(user, yuan * 10, id)] : []
}

/** what a chat message says, in the editor's words: none for what isn't a viewer's line or gift, and for a free gift */
export function read(body: Buffer): Viewer[] {
  const message = json(body), data = object(message?.data)
  switch (string(message?.cmd).split(':')[0]) {
    case 'DANMU_MSG': {
      const info = Array.isArray(message!.info) ? message!.info as unknown[] : [], meta = Array.isArray(info[0]) ? info[0] as unknown[] : []
      const text = string(info[1]), user = string((Array.isArray(info[2]) ? info[2] as unknown[] : [])[1])
      const id = string(json(string(object(meta[15])?.extra))?.id_str)
      return text && user ? [{ type: 'said', user, text, ...(id ? { id } : {}) }] : []
    }
    case 'SUPER_CHAT_MESSAGE': return superChat(string(object(data?.user_info)?.uname), string(data?.message), Number(data?.price), data?.id ? String(data.id) : '')
    case 'SEND_GIFT': case 'SEND_GIFT_V2': {
      const given = data && gift(data)
      return given ? paid(given.user, given.coins / COINS, given.id && 'gift-' + given.id) : []
    }
    case 'GUARD_BUY': { const user = string(data?.username); return user ? [{ type: 'guard', user }] : [] }
    default: return []
  }
}

/** which characters of the two names Bilibili publishes make the signing key, in order */
const KEY_ORDER = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13]
/** the signing key, from the two image addresses in /x/web-interface/nav (their file names), or null */
export function signingKey(img: unknown, sub: unknown): string | null {
  const name = (url: unknown) => /\/([^/.]+)\.\w+$/.exec(string(url))?.[1] ?? ''
  const raw = name(img) + name(sub)
  return raw.length >= 64 ? KEY_ORDER.map((at) => raw[at]).join('') : null
}
/** a request's query with the signature the web page gives it: sorted, without !'()*, then its MD5 with the key */
export function signed(parameters: Record<string, string | number>, key: string, seconds: number): string {
  const all: Record<string, string | number> = { ...parameters, wts: seconds }
  const query = Object.keys(all).sort().map((name) => encodeURIComponent(name) + '=' + encodeURIComponent(String(all[name]).replace(/[!'()*]/g, ''))).join('&')
  return query + '&w_rid=' + createHash('md5').update(query + key).digest('hex')
}
