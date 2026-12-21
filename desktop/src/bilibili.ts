// Bilibili for the Stage editor: a live room's chat, and the streamer's own sign-in by QR code. Bilibili sends next to no
// chat to a connection that isn't signed in (and masks the viewers' names), and a page can neither sign in there nor
// open its chat with a cookie, so both live here and the editor gets only what the viewers said and gave (ipc.ts).
// This is the interface Bilibili's own web page uses, not its open platform: it can change without notice.
// The sign-in is the streamer's account: of its cookies only the one that identifies it is kept (not the token that
// posting needs), encrypted (secrets.ts), sent in the Cookie header to https://*.bilibili.com and nowhere else, never
// given to the page and never logged. Plain Node: main.ts gives it fetch, `ws` and the store.
import type { BilibiliLogin, BilibiliRoomEvent, BilibiliState, BilibiliTrouble } from '#protocol/bilibili'
import { readBilibiliRoom } from '#protocol/bilibili'
import { AUTH, AUTH_REPLY, decode, encode, HEARTBEAT, json, MAX_PACKET, MESSAGE, read, signed, signingKey } from './bilibiliWire'

/** the part of a `ws` WebSocket used here */
export type ChatSocket = {
  on(event: 'open', listener: () => void): void
  on(event: 'message', listener: (data: unknown, binary: boolean) => void): void
  on(event: 'close', listener: () => void): void
  on(event: 'error', listener: (error: Error) => void): void
  send(data: Buffer | string): void
  terminate(): void
}
type Owner = {
  send(channel: string, ...args: unknown[]): void
  isDestroyed(): boolean
  on(event: 'destroyed' | 'did-start-loading' | 'render-process-gone', listener: () => void): unknown
}
export type BilibiliDeps = {
  fetch(url: string, init: { headers: Record<string, string>; redirect: 'error'; signal: AbortSignal }): Promise<Response>
  connect(url: string, options: { headers: Record<string, string>; maxPayload: number }): ChatSocket
  /** the sign-in as it was saved, and a new one saved ('' removes it): true once it is written */
  load(): string | null
  save(text: string): Promise<boolean>
}

type Account = { uid: number; sessdata: string; expires: number; name: string }
/** Bilibili turns away what doesn't look like a browser on its own site */
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', Referer: 'https://live.bilibili.com/', Origin: 'https://live.bilibili.com' }
const SIGNED_OUT = -101, LIMITED = new Set([-352, -412]), NO_ROOM = 60004
/** the login poll's answers while there is none yet */
const NOT_SCANNED = 86101, NOT_CONFIRMED = 86090, CODE_EXPIRED = 86038
/** a poll that didn't get through is asked again; this many in a row and the sign-in has failed */
export const MISSES = 3
export const POLL = 2_000, CODE_LASTS = 180_000, BEAT = 30_000, AUTH_WAIT = 15_000, SILENT = 70_000
/** how long before the next try: 2, 4, 8 … seconds, at most a minute */
export const retryWait = (attempt: number) => Math.min(60, 2 ** attempt) * 1000

class Trouble extends Error { constructor(readonly why: BilibiliTrouble | 'no-room') { super(why) } }
type Json = Record<string, unknown>
const object = (value: unknown): Json => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {}
const site = (url: string) => { try { const u = new URL(url); return /^(https|wss):$/.test(u.protocol) && !u.port && !u.username && u.hostname.endsWith('.bilibili.com') } catch { return false } }
const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return }
  const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve() }
  const timer = setTimeout(done, ms)
  signal.addEventListener('abort', done)
})

function readAccount(text: string | null): Account | null {
  const v = object(text ? json(text) : null)
  return typeof v.uid === 'number' && typeof v.sessdata === 'string' && v.sessdata && typeof v.expires === 'number' && typeof v.name === 'string'
    ? { uid: v.uid, sessdata: v.sessdata, expires: v.expires, name: v.name } : null
}

/** the account a confirmed sign-in gives: in its cookies as a browser gets them, and also in the address it sends a
 *  browser on to (kept as written there, percent signs and all: that is the cookie's own value) */
export function accountFrom(cookies: string[], address: unknown): Account | null {
  const values = new Map<string, string>()
  const query = typeof address === 'string' ? address.slice(address.indexOf('?') + 1).split('#')[0].split('&') : []
  for (const part of [...query, ...cookies.map((cookie) => cookie.split(';')[0])]) { const at = part.indexOf('='); if (at > 0 && at < part.length - 1) values.set(part.slice(0, at).trim(), part.slice(at + 1).trim()) }
  const uid = Number(values.get('DedeUserID')), sessdata = values.get('SESSDATA') ?? '', expires = Number(values.get('Expires')) * 1000
  if (!Number.isSafeInteger(uid) || uid <= 0 || !/^[\x21-\x3a\x3c-\x7e]{8,2000}$/.test(sessdata)) return null
  return { uid, sessdata, expires: Number.isFinite(expires) && expires > 0 ? expires : 0, name: '' }
}

export function bilibiliHost({ fetch, connect, load, save }: BilibiliDeps) {
  // ------------------------------------------------ requests
  async function ask(url: string, signal: AbortSignal, cookie = ''): Promise<{ reply: Json; cookies: string[] }> {
    if (!site(url)) throw new Trouble('server')
    const answer = await fetch(url, { headers: { ...BROWSER, ...(cookie ? { Cookie: cookie } : {}) }, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) })
    if (answer.status === 412) throw new Trouble('limited')
    if (!answer.ok) throw new Trouble('network')
    const reply = object(await answer.json())
    if (LIMITED.has(Number(reply.code))) throw new Trouble('limited')
    return { reply, cookies: answer.headers.getSetCookie() }
  }
  /** the identity Bilibili hands to any browser that visits: asked for once, kept while the app runs */
  let visitor = ''
  async function visitorId(signal: AbortSignal) {
    if (!visitor) {
      const id = object((await ask('https://api.bilibili.com/x/frontend/finger/spi', signal)).reply.data).b_3
      if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) throw new Trouble('server')
      visitor = id
    }
    return visitor
  }
  const cookieOf = (a: Account, buvid = '') => `SESSDATA=${a.sessdata}; DedeUserID=${a.uid}` + (buvid ? `; buvid3=${buvid}` : '')

  // ------------------------------------------------ the editor's page: one at a time, and all of it goes with the page
  let owner: Owner | null = null
  const watched = new WeakSet<Owner>()
  const tell = (channel: string, ...args: unknown[]) => { if (owner && !owner.isDestroyed()) owner.send(channel, ...args) }
  function attach(page: Owner) {
    owner = page
    if (watched.has(page)) return
    watched.add(page)
    const gone = () => { if (owner === page) { leave(); cancelLogin(); owner = null } }
    page.on('destroyed', gone); page.on('did-start-loading', gone); page.on('render-process-gone', gone)
  }

  // ------------------------------------------------ the account
  /** undefined until it is first asked for (the store opens as the app starts) */
  let account: Account | null | undefined
  let kept = true, ended = false
  let login: { state: BilibiliLogin; abort: AbortController } | null = null
  const signedIn = () => {
    if (account === undefined) account = readAccount(load())
    if (account && account.expires && account.expires <= Date.now()) forget(true)
    return account
  }
  const state = (): BilibiliState => { const a = signedIn(); return { account: a ? { name: a.name } : null, kept, ended, login: login?.state ?? null } }
  const changed = () => tell('livliv:bilibili-state', state())
  function forget(byBilibili: boolean) {
    account = null; ended = byBilibili; kept = true
    void save('')
    changed()
  }
  function cancelLogin() { login?.abort.abort(); login = null }

  async function signIn(mine: NonNullable<typeof login>) {
    const { signal } = mine.abort, show = (next: BilibiliLogin) => { if (login === mine) { mine.state = next; changed() } }
    try {
      const made = object((await ask('https://passport.bilibili.com/x/passport-login/web/qrcode/generate', signal)).reply.data)
      const link = made.url, key = made.qrcode_key
      if (typeof link !== 'string' || !site(link) || typeof key !== 'string' || !/^[\w-]{1,200}$/.test(key)) { show({ step: 'failed', why: 'refused' }); return }
      show({ step: 'waiting', link })
      for (let missed = 0, until = Date.now() + CODE_LASTS; Date.now() < until;) {
        await pause(POLL, signal)
        if (signal.aborted) return
        // a moment without network while the streamer reaches for their phone isn't the end of it
        let answer: Awaited<ReturnType<typeof ask>>
        try { answer = await ask(`https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${key}`, signal); missed = 0 } catch (error) {
          if (signal.aborted || ++missed >= MISSES) throw error
          continue
        }
        const { reply, cookies } = answer
        const data = object(reply.data), code = Number(data.code)
        if (code === NOT_SCANNED) continue
        if (code === NOT_CONFIRMED) { if (mine.state.step !== 'scanned') show({ step: 'scanned' }); continue }
        if (code === CODE_EXPIRED) break
        const found = code === 0 ? accountFrom(cookies, data.url) : null
        if (!found) { show({ step: 'failed', why: 'refused' }); return }
        try { const name = object((await ask('https://api.bilibili.com/x/web-interface/nav', signal, cookieOf(found))).reply.data).uname; if (typeof name === 'string') found.name = name.slice(0, 60) } catch { /* signed in all the same */ }
        if (login !== mine) return
        login = null; account = found; ended = false
        kept = await save(JSON.stringify(found)).catch(() => false)
        changed(); reopen()
        return
      }
      show({ step: 'expired' })
    } catch { if (!signal.aborted) show({ step: 'failed', why: 'network' }) }
  }

  // ------------------------------------------------ the room: one at a time
  type Line = { id: string; room: string; abort: AbortController }
  let line: Line | null = null
  const say = (mine: Line, event: BilibiliRoomEvent) => { if (line === mine) tell('livliv:bilibili-room', mine.id, event) }
  function leave() { line?.abort.abort(); line = null }
  function start(id: string, room: string) {
    leave()
    const mine: Line = { id, room, abort: new AbortController() }
    line = mine
    void follow(mine)
  }
  /** signed in or out: the room is entered again as whoever it is now */
  function reopen() { if (line) { const { id, room } = line; start(id, room); if (line) say(line, { type: 'connecting' }) } }

  async function follow(mine: Line) {
    for (let attempt = 1; line === mine; attempt++) {
      let why: BilibiliTrouble = 'network'
      try { await listen(mine, await enter(mine, attempt), () => { attempt = 0; say(mine, { type: 'on' }) }) } catch (error) {
        if (error instanceof Trouble && error.why === 'no-room') { say(mine, { type: 'no-room' }); if (line === mine) line = null; return }
        if (error instanceof Trouble) why = error.why as BilibiliTrouble
      }
      if (line !== mine) return
      say(mine, { type: 'retrying', why })
      await pause(retryWait(Math.max(1, attempt)), mine.abort.signal)
    }
  }

  /** what it takes to enter a room: its real number, the server and what to say to it */
  async function enter({ room, abort: { signal } }: Line, attempt: number): Promise<{ url: string; auth: string }> {
    const found = (await ask(`https://api.live.bilibili.com/room/v1/Room/room_init?id=${room}`, signal)).reply
    if (Number(found.code) === NO_ROOM) throw new Trouble('no-room')
    const real = object(found.data).room_id
    if (typeof real !== 'number') throw new Trouble('server')
    let given: Json | null = null, who: Json = { uid: 0 }
    const a = signedIn()
    if (a) {
      const buvid = await visitorId(signal), cookie = cookieOf(a, buvid)
      const nav = object((await ask('https://api.bilibili.com/x/web-interface/nav', signal, cookie)).reply.data), images = object(nav.wbi_img), key = signingKey(images.img_url, images.sub_url)
      if (nav.isLogin === true) {
        if (!key) throw new Trouble('server')
        const { reply } = await ask('https://api.live.bilibili.com/xlive/web-room/v1/index/getDanmuInfo?' + signed({ id: real, type: 0, web_location: '444.8' }, key, Math.floor(Date.now() / 1000)), signal, cookie)
        if (Number(reply.code) !== SIGNED_OUT) { given = object(reply.data); who = { uid: a.uid, buvid } }
      } else if (nav.isLogin !== false) throw new Trouble('server')
      // not signed in any more, as far as Bilibili is concerned: forgotten, and the room is read signed out
      if (!given && account === a) forget(true)
    }
    given ??= object((await ask(`https://api.live.bilibili.com/room/v1/Danmu/getConf?room_id=${real}&platform=pc&player=web`, signal)).reply.data)
    const list = Array.isArray(given.host_list) ? given.host_list : Array.isArray(given.host_server_list) ? given.host_server_list : []
    const hosts = list.map((h) => object(h).host).filter((h): h is string => typeof h === 'string')
    const url = `wss://${hosts[(Math.max(1, attempt) - 1) % Math.max(1, hosts.length)]}/sub`
    if (!hosts.length || !site(url) || typeof given.token !== 'string') throw new Trouble('server')
    return { url, auth: JSON.stringify({ ...who, roomid: real, protover: 2, platform: 'web', type: 2, key: given.token }) }
  }

  /** the room's chat until the connection ends; it always ends by throwing */
  function listen(mine: Line, { url, auth }: { url: string; auth: string }, on: () => void) {
    return new Promise<never>((_, reject) => {
      const { signal } = mine.abort
      if (signal.aborted) { reject(new Trouble('network')); return }
      const socket = connect(url, { headers: BROWSER, maxPayload: MAX_PACKET })
      let heard = Date.now(), live = false
      const end = (why: BilibiliTrouble) => { clearTimeout(waiting); clearInterval(beat); signal.removeEventListener('abort', stop); socket.terminate(); reject(new Trouble(why)) }
      const stop = () => end('network')
      const waiting = setTimeout(() => end('server'), AUTH_WAIT)
      const beat = setInterval(() => { if (!live) return; if (Date.now() - heard > SILENT) end('server'); else socket.send(encode(HEARTBEAT)) }, BEAT)
      signal.addEventListener('abort', stop)
      socket.on('error', () => end('network'))
      socket.on('close', () => end('network'))
      socket.on('open', () => socket.send(encode(AUTH, auth)))
      socket.on('message', (data) => {
        if (!Buffer.isBuffer(data) || signal.aborted) return
        heard = Date.now()
        for (const packet of decode(data)) {
          if (packet.operation === MESSAGE) { for (const event of read(packet.body)) say(mine, event) }
          else if (packet.operation === AUTH_REPLY && !live) {
            if (Number(json(packet.body)?.code) !== 0) { end('server'); return }
            live = true; clearTimeout(waiting); socket.send(encode(HEARTBEAT)); on()
          }
        }
      })
    })
  }

  return {
    state(page: Owner) { attach(page); return state() },
    login(page: Owner): BilibiliState {
      attach(page); cancelLogin()
      login = { state: { step: 'starting' }, abort: new AbortController() }
      void signIn(login)
      return state()
    },
    cancelLogin(): BilibiliState { cancelLogin(); return state() },
    signOut(): BilibiliState { cancelLogin(); if (signedIn()) { forget(false); reopen() } return state() },
    /** reads a room for this page, in place of the one read now: false when the id or the room can't be one */
    open(page: Owner, id: unknown, room: unknown): boolean {
      const number = readBilibiliRoom(room)
      if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !number) return false
      attach(page); start(id, number)
      return true
    },
    close(id: unknown) { if (line?.id === id) leave() },
  }
}
export type BilibiliHost = ReturnType<typeof bilibiliHost>
