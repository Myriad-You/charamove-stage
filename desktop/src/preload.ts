// window.livlivDesktop: everything the page can ask of the shell, and nothing more. Sandboxed
// preloads can't load other files, so this one stands alone; the main process checks every call again (ipc.ts:
// only the top frame of our own origin). Stage's side is stage/src/desktopBridge.ts; the website has its own. Version 1:
//   api, version, platform, role ('main' | 'stage')
//   capabilities()                       the modules that are on: 'stage-window', 'global-hotkeys', 'local-commands'...
//   localPort()                          { port, commandUrl } of the local endpoint, or null when it is off
//   hotkeys.list() / set(bindings) / reset()   [{ accelerator, do }] with whether each registered
//   hotkeys.enabled() / enable(on)        whether global hotkeys are on (LivLiv Stage: off until turned on)
//   window.clickThrough(mode) / alwaysOnTop(on) / minimize() / close() / menu() / dragStart() / dragEnd()
//   window.openStage('/live/<id>?…')     opens a stage window
//   onCommand(cb) -> unsubscribe        a stage's commands (hotkeys, local endpoint), as CmdBody
//   secrets.all() / set(name, key)       the API keys and sign-in, encrypted by the system; a save answers once written
//                                        (the Stage editor only; secrets.ts)
//   voicebox.profiles() / speak(id, line, language) / transcribe(id, wav, language) / cancel(id)   Voicebox on this
//                                        computer (the Stage editor only; results, never thrown: voicebox.ts)
//   bilibili.get() / login() / cancelLogin() / signOut() / open(id, room) / close(id)   a Bilibili live room's chat and
//                                        the streamer's sign-in there, which stays in the app (the Stage editor only;
//                                        bilibili.ts)
//   blivechat.get() / choose() / remove() / open(id) / close(id)   the chat blivechat gives its plugins, Stage being one
//                                        (the Stage editor only; blivechat.ts)
//   obs.get() / connect(address, password) / disconnect() / forget() / setUp() / scene(name) / stream(on)   OBS on this
//                                        computer (the Stage editor only; obs.ts); stream only within a click or a key
//   updates.get() / set(check) / dismiss(version)   a newer release on GitHub, checked at most once a day (the Stage
//                                        editor only; null in a development run: updates.ts)
// The page's side and this one share one description of all this, the protocol package's DesktopApi: what is given here
// is checked against it. Types only, so this file still loads nothing but Electron.
import type { MotionEvent, MotionSettings, MotionState } from '#protocol/tracking'
import type { StageApiState, StageControlRequest } from '#protocol/stageCommands'
import type { NeuroAnswer, NeuroConfig, NeuroMessage, NeuroSpeech, NeuroState } from '#protocol/neuro'
import type { CollabConfig, CollabState } from '#protocol/collab'
import type { AiriGameConfig, AiriGameConnection, AiriGameEvent, AiriGameMessage, AiriGameSnapshot } from '#protocol/airiGame'
import type { ExternalSelection } from '#protocol/neuro'
import type { VoiceboxProfile, VoiceboxResult } from '#protocol/voicebox'
import type { DesktopApi, DesktopInfo } from '#protocol/bridge'
import type { UpdateNote } from '#protocol/bridge'
import type { CmdBody } from '#protocol/commands'
import type { RealtimeSocketEvent } from '#protocol/realtime'
import type { BilibiliRoomEvent, BilibiliState } from '#protocol/bilibili'
import type { BlivechatEvent, BlivechatState } from '#protocol/blivechat'
import type { ObsSetup, ObsState } from '#protocol/obs'
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const info = ipcRenderer.sendSync('livliv:info') as DesktopInfo | null
if (info) {
  const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args)
  const win = (op: string, arg?: unknown) => invoke('livliv:window', op, arg)
  /** what the shell says about the window, until the page stops listening */
  const told = (channel: string, callback: (on: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, on: boolean) => callback(on)
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.removeListener(channel, listener) }
  }
  const api = {
    ...info,
    ...(info.stageEditor ? {
      vision: {
        list: (): Promise<{ id: string; name: string }[]> => invoke('livliv:vision', 'list'),
        frame: (sourceId: string): Promise<{ mimeType: 'image/jpeg'; data: string } | null> => invoke('livliv:vision', 'frame', sourceId),
      },
      airiGame: {
        selectBridge: (): Promise<string | null> => invoke('livliv:airi-game', 'select-bridge'),
        connect: (id: string, config: AiriGameConfig): Promise<AiriGameConnection> => invoke('livliv:airi-game', 'connect', id, config),
        stop: (id: string): Promise<void> => invoke('livliv:airi-game', 'stop', id),
        cancel: (id: string): Promise<void> => invoke('livliv:airi-game', 'cancel', id),
        snapshot: (id: string, image: boolean): Promise<AiriGameSnapshot> => invoke('livliv:airi-game', 'snapshot', id, image),
        execute: (id: string, action: ExternalSelection): Promise<AiriGameMessage> => invoke('livliv:airi-game', 'execute', id, action),
        onEvent: (callback: (event: AiriGameEvent) => void) => {
          const listener = (_event: IpcRendererEvent, event: AiriGameEvent) => callback(event)
          ipcRenderer.on('livliv:airi-game-event', listener)
          return () => { ipcRenderer.removeListener('livliv:airi-game-event', listener) }
        },
      },
      collab: {
        get: (): Promise<CollabState> => invoke('livliv:collab', 'get'),
        start: (config: CollabConfig): Promise<CollabState> => invoke('livliv:collab', 'start', config),
        stop: (): Promise<CollabState> => invoke('livliv:collab', 'stop'),
        onState: (callback: (state: CollabState) => void) => {
          const listener = (_event: IpcRendererEvent, state: CollabState) => callback(state)
          ipcRenderer.on('livliv:collab-state', listener)
          return () => { ipcRenderer.removeListener('livliv:collab-state', listener) }
        },
      },
      neuro: {
        get: (): Promise<NeuroState> => invoke('livliv:neuro', 'get'),
        set: (config: NeuroConfig): Promise<NeuroState> => invoke('livliv:neuro', 'set', config),
        answer: (id: string, value: NeuroAnswer) => ipcRenderer.send('livliv:neuro-result', id, value),
        speech: (status: NeuroSpeech): Promise<void> => invoke('livliv:neuro', 'speech', status),
        onMessage: (callback: (message: NeuroMessage) => void) => {
          const listener = (_event: IpcRendererEvent, message: NeuroMessage) => callback(message)
          ipcRenderer.on('livliv:neuro-message', listener)
          return () => { ipcRenderer.removeListener('livliv:neuro-message', listener) }
        },
        onState: (callback: (state: NeuroState) => void) => {
          const listener = (_event: IpcRendererEvent, state: NeuroState) => callback(state)
          ipcRenderer.on('livliv:neuro-state', listener)
          return () => { ipcRenderer.removeListener('livliv:neuro-state', listener) }
        },
      },
      tracking: { get: (): Promise<MotionState> => invoke('livliv:tracking', 'get'), set: (settings: MotionSettings): Promise<MotionState> => invoke('livliv:tracking', 'set', settings) },
      // the API keys and sign-in, kept encrypted by the system (secrets.ts): all, once as the page starts (null: no system
      // encryption); a save answers true once it is written
      secrets: {
        all: (): { keys: Record<string, string>; lost: string[] } | null => ipcRenderer.sendSync('livliv:secrets', 'all'),
        set: (name: string, value: string): Promise<boolean> => invoke('livliv:secrets-set', name, value),
      },
      // a realtime call's WebSocket, opened by the app with the key in its header (realtimeSocket.ts)
      realtimeSocket: {
        open: (id: string, url: string, key: string): Promise<boolean> => invoke('livliv:realtime-socket', 'open', id, url, key),
        send: (id: string, data: string): Promise<boolean> => invoke('livliv:realtime-socket', 'send', id, data),
        close: (id: string): Promise<void> => invoke('livliv:realtime-socket', 'close', id),
        onEvent: (callback: (id: string, event: RealtimeSocketEvent) => void) => {
          const listener = (_event: IpcRendererEvent, id: string, value: RealtimeSocketEvent) => callback(id, value)
          ipcRenderer.on('livliv:realtime-socket-event', listener)
          return () => { ipcRenderer.removeListener('livliv:realtime-socket-event', listener) }
        },
      },
      // a Bilibili live room's chat, read by the app signed in as the streamer (bilibili.ts)
      bilibili: {
        get: (): Promise<BilibiliState> => invoke('livliv:bilibili', 'get'),
        login: (): Promise<BilibiliState> => invoke('livliv:bilibili', 'login'),
        cancelLogin: (): Promise<BilibiliState> => invoke('livliv:bilibili', 'cancel-login'),
        signOut: (): Promise<BilibiliState> => invoke('livliv:bilibili', 'sign-out'),
        onState: (callback: (state: BilibiliState) => void) => {
          const listener = (_event: IpcRendererEvent, state: BilibiliState) => callback(state)
          ipcRenderer.on('livliv:bilibili-state', listener)
          return () => { ipcRenderer.removeListener('livliv:bilibili-state', listener) }
        },
        open: (id: string, room: string): Promise<boolean> => invoke('livliv:bilibili', 'open', id, room),
        close: (id: string): Promise<void> => invoke('livliv:bilibili', 'close', id),
        onRoom: (callback: (id: string, event: BilibiliRoomEvent) => void) => {
          const listener = (_event: IpcRendererEvent, id: string, value: BilibiliRoomEvent) => callback(id, value)
          ipcRenderer.on('livliv:bilibili-room', listener)
          return () => { ipcRenderer.removeListener('livliv:bilibili-room', listener) }
        },
      },
      // what blivechat on this computer gives its plugins (blivechat.ts)
      blivechat: {
        get: (): Promise<BlivechatState> => invoke('livliv:blivechat', 'get'),
        choose: (): Promise<BlivechatState> => invoke('livliv:blivechat', 'choose'),
        remove: (): Promise<BlivechatState> => invoke('livliv:blivechat', 'remove'),
        open: (id: string): Promise<boolean> => invoke('livliv:blivechat', 'open', id),
        close: (id: string): Promise<void> => invoke('livliv:blivechat', 'close', id),
        onRoom: (callback: (id: string, event: BlivechatEvent) => void) => {
          const listener = (_event: IpcRendererEvent, id: string, value: BlivechatEvent) => callback(id, value)
          ipcRenderer.on('livliv:blivechat-room', listener)
          return () => { ipcRenderer.removeListener('livliv:blivechat-room', listener) }
        },
      },
      // OBS, through its own WebSocket server (obs.ts): the password goes in and never comes back
      obs: {
        get: (): Promise<ObsState> => invoke('livliv:obs', 'get'),
        connect: (address: string, password: string | null): Promise<ObsState> => invoke('livliv:obs', 'connect', address, password),
        disconnect: (): Promise<ObsState> => invoke('livliv:obs', 'disconnect'),
        forget: (): Promise<ObsState> => invoke('livliv:obs', 'forget'),
        setUp: (): Promise<ObsSetup> => invoke('livliv:obs', 'setUp'),
        scene: (name: string): Promise<boolean> => invoke('livliv:obs', 'scene', name),
        // on air and off: only while the streamer's own press is being handled
        stream: (on: boolean): Promise<boolean> => navigator.userActivation.isActive ? invoke('livliv:obs', 'stream', on) : Promise.resolve(false),
        onState: (callback: (state: ObsState) => void) => {
          const listener = (_event: IpcRendererEvent, value: ObsState) => callback(value)
          ipcRenderer.on('livliv:obs-state', listener)
          return () => { ipcRenderer.removeListener('livliv:obs-state', listener) }
        },
      },
      voicebox: {
        profiles: (): Promise<VoiceboxResult<VoiceboxProfile[]>> => invoke('livliv:voicebox', 'profiles'),
        speak: (id: string, line: { profile: string; text: string; size?: string }, language: string): Promise<VoiceboxResult<ArrayBuffer>> => invoke('livliv:voicebox', 'speak', id, line, language),
        transcribe: (id: string, wav: ArrayBuffer, language?: string): Promise<VoiceboxResult<string>> => invoke('livliv:voicebox', 'transcribe', id, wav, language),
        cancel: (id: string): Promise<null> => invoke('livliv:voicebox', 'cancel', id),
      },
      onMotion: (callback: (event: MotionEvent) => void) => {
        const listener = (_event: IpcRendererEvent, value: MotionEvent) => callback(value)
        ipcRenderer.on('livliv:motion', listener)
        return () => { ipcRenderer.removeListener('livliv:motion', listener) }
      },
      updates: {
        get: (): Promise<UpdateNote | null> => invoke('livliv:updates', 'get'),
        set: (check: boolean): Promise<UpdateNote | null> => invoke('livliv:updates', 'set', check),
        dismiss: (version: string): Promise<UpdateNote | null> => invoke('livliv:updates', 'dismiss', version),
      },
    } : {}),
    capabilities: () => invoke('livliv:capabilities'),
    requests: { begin: () => invoke('livliv:request', 'begin'), cancel: (id: string) => invoke('livliv:request', 'cancel', id) },
    localPort: () => invoke('livliv:local'),
    stageApi: { get: (): Promise<StageApiState> => invoke('livliv:stage-api', 'get'), set: (enabled: boolean): Promise<StageApiState> => invoke('livliv:stage-api', 'set', enabled), rotate: (): Promise<StageApiState> => invoke('livliv:stage-api', 'rotate') },
    onControl: (callback: (request: StageControlRequest) => unknown) => {
      const listener = (_event: IpcRendererEvent, request: StageControlRequest) => {
        Promise.resolve().then(() => Date.now() > request.expires ? { ok: false, status: 503, error: 'Command expired' } : callback(request)).then((result) => ipcRenderer.send('livliv:control-result', request.id, result), (error: unknown) => ipcRenderer.send('livliv:control-result', request.id, { ok: false, status: 503, error: error instanceof Error ? error.message : 'Stage command failed' }))
      }
      ipcRenderer.on('livliv:control', listener)
      return () => { ipcRenderer.removeListener('livliv:control', listener) }
    },
    hotkeys: {
      list: () => invoke('livliv:hotkeys', 'list'),
      set: (bindings: unknown) => invoke('livliv:hotkeys', 'set', bindings),
      reset: () => invoke('livliv:hotkeys', 'reset'),
      enabled: () => invoke('livliv:hotkeys', 'enabled'),
      enable: (on: boolean) => invoke('livliv:hotkeys', 'enable', on),
    },
    window: {
      clickThrough: (mode: unknown) => win('clickThrough', mode),
      alwaysOnTop: (on: unknown) => win('alwaysOnTop', on),
      minimize: () => win('minimize'),
      close: () => win('close'),
      menu: () => win('menu'),
      dragStart: () => win('dragStart'),
      dragEnd: () => win('dragEnd'),
      openStage: (path: unknown) => win('openStage', path),
      ...(info.titleBar ? {
        titleBar: (show: unknown) => win('titleBar', show),
        onFullScreen: (callback: (on: boolean) => void) => told('livliv:full-screen', callback),
      } : {}),
      ...(info.stageEditor ? { onMinimized: (callback: (on: boolean) => void) => told('livliv:minimized', callback) } : {}),
    },
    onCommand: (cb: (cmd: CmdBody) => void) => {
      if (typeof cb !== 'function') return () => {}
      const f = (_e: IpcRendererEvent, cmd: CmdBody) => cb(cmd)
      ipcRenderer.on('livliv:command', f)
      ipcRenderer.send('livliv:listening', ipcRenderer.listenerCount('livliv:command'))
      return () => {
        ipcRenderer.removeListener('livliv:command', f)
        ipcRenderer.send('livliv:listening', ipcRenderer.listenerCount('livliv:command'))
      }
    },
  } satisfies DesktopApi
  contextBridge.exposeInMainWorld('livlivDesktop', api)
}
