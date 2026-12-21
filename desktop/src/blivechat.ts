// blivechat (github.com/xfgryujk/blivechat) as a source of Bilibili's chat: Stage is one of its plugins. A plugin there
// is a folder with a plugin.json, whose command blivechat runs as it starts, giving it a port and a token made for that
// run. Ours is one shell line that writes the two into its own folder, so there is no program to ship; Stage reads them
// and connects to blivechat on this computer. The token stays good until blivechat closes or the plugin is turned off.
// blivechat names a room by the streamer's identity code (身份码): that never leaves this file. Plain Node: main.ts gives
// it fetch, `ws` and where the folder is remembered.
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BlivechatEvent, BlivechatState } from '#protocol/blivechat'
import type { ChatSocket } from './bilibili'
import { COINS, json, paid, superChat } from './bilibiliWire'

/** the plugin's folder in blivechat, and the file its command writes there */
export const PLUGIN = 'stage-chat', LINK = 'stage-link.txt'
/** blivechat's commands (its blcsdk/models.py) */
const HEARTBEAT = 0, INIT = 1, ADD_ROOM = 2, ROOM_INIT = 3, DEL_ROOM = 4, TEXT = 50, GIFT = 51, MEMBER = 52, SUPER_CHAT = 53
/** how often it is looked for, how often we say we are here (it lets go after 35 s), and how long it may say nothing */
export const RETRY = 3_000, BEAT = 15_000, SILENT = 70_000

/** what blivechat runs, in the plugin's folder, through the system's shell */
export const pluginCommand = (platform: string) => platform === 'win32'
  ? `(echo %BLC_PORT%& echo %BLC_TOKEN%)>${LINK}`
  : `umask 077; printf '%s\\n' "$BLC_PORT" "$BLC_TOKEN" > ${LINK}`
const pluginsOf = (folder: string) => join(folder, 'data', 'plugins')

export function installPlugin(folder: string, about: { name: string; version: string; platform: string }): BlivechatState['error'] {
  if (!['blivechat.exe', 'blcsdk'].some((name) => existsSync(join(folder, name))) || !existsSync(join(folder, 'data'))) return 'not-blivechat'
  try {
    const own = join(pluginsOf(folder), PLUGIN)
    mkdirSync(own, { recursive: true })
    writeFileSync(join(own, 'plugin.json'), JSON.stringify({
      name: about.name, version: about.version, author: about.name,
      description: `把弹幕、礼物、醒目留言和上舰转给这台电脑上的 ${about.name}。需要开启“通过服务器转发消息”选项`,
      run: pluginCommand(about.platform), enabled: true,
    }, null, 2))
    return null
  } catch { return 'not-written' }
}
/** our two files, and the folder if nothing else is in it */
export function removePlugin(folder: string) {
  const own = join(pluginsOf(folder), PLUGIN)
  try { for (const name of ['plugin.json', LINK]) rmSync(join(own, name), { force: true }); rmdirSync(own) } catch { /* gone, or kept for what else is in it */ }
}
/** where blivechat listens and the token it gave its plugin, or null */
export function readLink(folder: string): { port: number; token: string } | null {
  let text: string
  try { text = readFileSync(join(pluginsOf(folder), PLUGIN, LINK), 'utf8') } catch { return null }
  const [port, token] = text.split(/\r?\n/).map((line) => line.trim())
  return /^\d{1,5}$/.test(port) && +port > 0 && +port < 65536 && /^[0-9a-fA-F]{32}$/.test(token ?? '') ? { port: +port, token } : null
}

type Json = Record<string, unknown>
const object = (value: unknown): Json => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {}
const string = (value: unknown) => typeof value === 'string' ? value : ''

/** what one of blivechat's messages says in the editor's words; none for the rest, and for what its plugins made up */
export function readMessage(message: Json): BlivechatEvent[] {
  if (object(message.extra).isFromPlugin === true) return []
  if (message.cmd === TEXT) {
    const data = Array.isArray(message.data) ? message.data as unknown[] : [], user = string(data[2]), text = string(data[4]), id = string(data[11])
    return user && text ? [{ type: 'said', user, text, ...(id ? { id } : {}) }] : []
  }
  const data = object(message.data), user = string(data.authorName), id = string(data.id)
  if (message.cmd === GIFT) return paid(user, Number(data.totalCoin) / COINS, id && 'gift-' + id)
  if (message.cmd === MEMBER) return user ? [{ type: 'guard', user, ...(id ? { id: 'guard-' + id } : {}) }] : []
  if (message.cmd === SUPER_CHAT) return superChat(user, string(data.content), Number(data.price), id)
  return []
}

type Owner = {
  send(channel: string, ...args: unknown[]): void
  isDestroyed(): boolean
  on(event: 'destroyed' | 'did-start-loading' | 'render-process-gone', listener: () => void): unknown
}
export type BlivechatDeps = {
  fetch(url: string, init: { headers: Record<string, string>; redirect: 'error'; signal: AbortSignal }): Promise<Response>
  connect(url: string, options: { headers: Record<string, string>; maxPayload: number }): ChatSocket
  load(): string
  save(folder: string): void
  about: { name: string; version: string; platform: string }
}

export function blivechatHost({ fetch, connect, load, save, about }: BlivechatDeps) {
  let error: BlivechatState['error'] = null
  const state = (): BlivechatState => ({ folder: load() || null, error })

  type Line = { id: string; owner: Owner; end: (() => void) | null; timer: ReturnType<typeof setTimeout> | undefined; told: string }
  let line: Line | null = null
  const watched = new WeakSet<Owner>()
  const say = (mine: Line, event: BlivechatEvent) => {
    if (line !== mine || mine.owner.isDestroyed()) return
    // how it goes is told once, not at every look
    if (event.type === 'on' || event.type === 'waiting') { const now = JSON.stringify(event); if (now === mine.told) return; mine.told = now }
    mine.owner.send('livliv:blivechat-room', mine.id, event)
  }
  function leave() { const mine = line; line = null; if (mine) { clearTimeout(mine.timer); mine.end?.() } }
  function look(mine: Line) {
    if (line !== mine) return
    const folder = load(), link = folder ? readLink(folder) : null
    const again = () => { mine.end = null; if (line !== mine) return; say(mine, { type: 'waiting', why: 'closed' }); mine.timer = setTimeout(() => look(mine), RETRY) }
    if (link) listen(mine, link, again); else again()
  }

  function listen(mine: Line, { port, token }: { port: number; token: string }, over: () => void) {
    const headers = { Authorization: `Bearer ${token}` }, abort = new AbortController()
    const socket = connect(`ws://127.0.0.1:${port}/api/plugin/websocket`, { headers, maxPayload: 1024 * 1024 })
    let heard = Date.now(), ended = false, asked = 0, failed = false
    /** the room read: the first it opened, for as long as it has it (two at once would be mixed up) */
    let room = ''
    const end = () => { if (ended) return; ended = true; clearInterval(beat); abort.abort(); socket.terminate(); over() }
    const hello = () => socket.send(JSON.stringify({ cmd: HEARTBEAT, data: {} }))
    const beat = setInterval(() => { if (Date.now() - heard > SILENT) end(); else if (room || asked) hello() }, BEAT)
    mine.end = end
    /** the rooms it has now: asked for at every change, the last answer counts */
    async function rooms() {
      const turn = ++asked
      const answer = await fetch(`http://127.0.0.1:${port}/api/plugin/rooms`, { headers, redirect: 'error', signal: abort.signal })
      if (!answer.ok) throw new Error('refused')
      const value = object(await answer.json()).rooms
      if (ended || turn !== asked) return
      const open = (Array.isArray(value) ? value : []).map(object).filter((r) => typeof r.roomId === 'number').map((r) => ({ id: String(r.roomId), key: JSON.stringify(r.roomKey) }))
      const now = open.find((r) => r.key === room) ?? open[0]
      room = now?.key ?? ''
      say(mine, now ? { type: 'on', room: now.id } : { type: 'waiting', why: failed ? 'room-failed' : 'no-room' })
    }
    socket.on('error', end); socket.on('close', end)
    socket.on('message', (data) => {
      if (ended) return
      heard = Date.now()
      const message = json(String(data))
      if (!message) return
      if (message.cmd === HEARTBEAT) { hello(); return }
      if (message.cmd === ADD_ROOM) failed = false
      if (message.cmd === ROOM_INIT) failed = object(message.data).isSuccess === false
      if (message.cmd === INIT || message.cmd === ADD_ROOM || message.cmd === ROOM_INIT || message.cmd === DEL_ROOM) { rooms().catch(end); return }
      if (room && JSON.stringify(object(message.extra).roomKey) === room) for (const event of readMessage(message)) say(mine, event)
    })
  }

  return {
    state,
    /** the folder the streamer chose: the plugin is put there, and taken from where it was */
    choose(folder: string): BlivechatState {
      const before = load()
      error = installPlugin(folder, about)
      if (!error && before !== folder) { if (before) removePlugin(before); save(folder); line?.end?.() }
      return state()
    },
    remove(): BlivechatState { const folder = load(); if (folder) removePlugin(folder); save(''); error = null; line?.end?.(); return state() },
    open(page: Owner, id: unknown): boolean {
      if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) return false
      leave()
      if (!watched.has(page)) {
        watched.add(page)
        const gone = () => { if (line?.owner === page) leave() }
        page.on('destroyed', gone); page.on('did-start-loading', gone); page.on('render-process-gone', gone)
      }
      line = { id, owner: page, end: null, timer: undefined, told: '' }
      look(line)
      return true
    },
    close(id: unknown) { if (line?.id === id) leave() },
  }
}
export type BlivechatHost = ReturnType<typeof blivechatHost>
