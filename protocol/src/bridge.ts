// window.livlivDesktop: everything a page can ask of the desktop shell, as one type for both sides. The shell's preload
// (desktop/src/preload.ts) is checked against it, and LivLiv Stage's editor reads it (stage/src/desktopBridge.ts).
// An optional member is one a page may not find: in an older desktop build, or outside the Stage editor.
import type { CmdBody } from './commands'
import type { StageApiState, StageControlRequest } from './stageCommands'
import type { MotionEvent, MotionSettings, MotionState } from './tracking'
import type { ExternalSelection, NeuroAnswer, NeuroConfig, NeuroMessage, NeuroSpeech, NeuroState } from './neuro'
import type { CollabConfig, CollabState } from './collab'
import type { AiriGameConfig, AiriGameConnection, AiriGameEvent, AiriGameMessage, AiriGameSnapshot } from './airiGame'
import type { VoiceboxProfile, VoiceboxResult } from './voicebox'
import type { RealtimeSocketEvent } from './realtime'
import type { BilibiliRoomEvent, BilibiliState } from './bilibili'
import type { BlivechatEvent, BlivechatState } from './blivechat'
import type { ObsSetup, ObsState } from './obs'

/** a global hotkey: the keys and the command they send */
export type Binding = { accelerator: string; do: string }
/** a global hotkey and whether the system took it (`why` when it didn't) */
export type Shortcut = Binding & { ok: boolean; why?: string }
/** a newer release of the app than the one running, as the day's check on GitHub found it (desktop/src/updates.ts):
 *  check is the switch in Settings → General; newer is null when there is none, its note was closed or the switch is off */
export type UpdateNote = { check: boolean; newer: { version: string; url: string } | null }
/** who is asking: the shell's version, the system, a stage window or the main one, and whether it is the Stage editor */
export type DesktopInfo = { api: 1; version: string; platform: string; role: 'main' | 'stage'; stageEditor: boolean; /** the page draws this window's title bar */ titleBar?: boolean }

export type DesktopApi = DesktopInfo & {
  // ------------------------------------------------ the Stage editor only
  vision?: {
    list(): Promise<{ id: string; name: string }[]>
    frame(sourceId: string): Promise<{ mimeType: 'image/jpeg'; data: string } | null>
  }
  airiGame?: {
    selectBridge(): Promise<string | null>
    connect(id: string, config: AiriGameConfig): Promise<AiriGameConnection>
    stop(id: string): Promise<void>
    cancel(id: string): Promise<void>
    snapshot(id: string, image: boolean): Promise<AiriGameSnapshot>
    execute(id: string, action: ExternalSelection): Promise<AiriGameMessage>
    onEvent(callback: (event: AiriGameEvent) => void): () => void
  }
  collab?: { get(): Promise<CollabState>; start(config: CollabConfig): Promise<CollabState>; stop(): Promise<CollabState>; onState(callback: (state: CollabState) => void): () => void }
  neuro?: {
    get(): Promise<NeuroState>
    set(config: NeuroConfig): Promise<NeuroState>
    answer(id: string, value: NeuroAnswer): void
    speech(status: NeuroSpeech): Promise<void>
    onMessage(callback: (message: NeuroMessage) => void): () => void
    onState(callback: (state: NeuroState) => void): () => void
  }
  tracking?: { get(): Promise<MotionState>; set(settings: MotionSettings): Promise<MotionState> }
  /** the API keys and the sign-in, encrypted by the system: all of them and those it could no longer decrypt (null
   *  without system encryption), and one saved (true once it is written) */
  secrets?: { all(): { keys: Record<string, string>; lost: string[] } | null; set(name: string, value: string): Promise<boolean> }
  /** Voicebox on this computer: results, never thrown */
  voicebox?: {
    profiles(): Promise<VoiceboxResult<VoiceboxProfile[]>>
    speak(id: string, line: { profile: string; text: string; size?: string }, language: string): Promise<VoiceboxResult<ArrayBuffer>>
    transcribe(id: string, wav: ArrayBuffer, language?: string): Promise<VoiceboxResult<string>>
    cancel(id: string): Promise<null>
  }
  /** a realtime call's WebSocket (Bailian with a standard key), opened by the app with the key in its header */
  realtimeSocket?: {
    open(id: string, url: string, key: string): Promise<boolean>
    send(id: string, data: string): Promise<boolean>
    close(id: string): Promise<void>
    onEvent(callback: (id: string, event: RealtimeSocketEvent) => void): () => void
  }
  /** a Bilibili live room's chat and the streamer's sign-in there: the app keeps the sign-in, the page gets its name */
  bilibili?: {
    get(): Promise<BilibiliState>
    login(): Promise<BilibiliState>; cancelLogin(): Promise<BilibiliState>; signOut(): Promise<BilibiliState>
    onState(callback: (state: BilibiliState) => void): () => void
    /** reads a room's chat, in place of the one read now; what comes in goes to onRoom under this id */
    open(id: string, room: string): Promise<boolean>
    close(id: string): Promise<void>
    onRoom(callback: (id: string, event: BilibiliRoomEvent) => void): () => void
  }
  /** OBS, through its own WebSocket server: the password goes in (null: the one kept) and never comes back; stream does
   *  nothing outside a press of the streamer's */
  obs?: {
    get(): Promise<ObsState>; connect(address: string, password: string | null): Promise<ObsState>; disconnect(): Promise<ObsState>; forget(): Promise<ObsState>
    setUp(): Promise<ObsSetup>
    scene(name: string): Promise<boolean>
    stream(on: boolean): Promise<boolean>
    onState(callback: (state: ObsState) => void): () => void
  }
  /** blivechat on this computer, whose plugin Stage is: choose asks for its folder and puts the plugin there */
  blivechat?: {
    get(): Promise<BlivechatState>; choose(): Promise<BlivechatState>; remove(): Promise<BlivechatState>
    /** reads the room it has open; what comes in goes to onRoom under this id */
    open(id: string): Promise<boolean>
    close(id: string): Promise<void>
    onRoom(callback: (id: string, event: BlivechatEvent) => void): () => void
  }
  onMotion?(callback: (event: MotionEvent) => void): () => void
  /** a newer release on GitHub, checked at most once a day; null in a development run, which never checks */
  updates?: { get(): Promise<UpdateNote | null>; set(check: boolean): Promise<UpdateNote | null>; dismiss(version: string): Promise<UpdateNote | null> }
  // ------------------------------------------------ every page
  /** the modules that are on: 'stage-window', 'global-hotkeys', 'local-commands'... */
  capabilities(): Promise<string[]>
  requests: { begin(): Promise<string>; cancel(id: string): Promise<void> }
  /** the local command endpoint, or null when it is off */
  localPort(): Promise<{ port: number; commandUrl: string } | null>
  stageApi?: { get(): Promise<StageApiState>; set(enabled: boolean): Promise<StageApiState>; rotate(): Promise<StageApiState> }
  onControl?(callback: (request: StageControlRequest) => unknown): () => void
  hotkeys: {
    list(): Promise<Shortcut[]>; set(bindings: Binding[]): Promise<Shortcut[]>; reset(): Promise<Shortcut[]>
    /** absent in older desktop builds, where global hotkeys were always on */
    enabled?(): Promise<boolean>; enable?(on: boolean): Promise<Shortcut[]>
  }
  /** the website's live window: checked again in the shell, so anything may be passed */
  window: {
    clickThrough(mode: unknown): Promise<unknown>; alwaysOnTop(on: unknown): Promise<unknown>
    minimize(): Promise<unknown>; close(): Promise<unknown>; menu(): Promise<unknown>
    dragStart(): Promise<unknown>; dragEnd(): Promise<unknown>
    /** opens a stage window at '/live/<id>?…' */
    openStage(path: unknown): Promise<unknown>
    /** the page's own title bar is the editor's, or the strip above its preview (stage/src/titleBar.ts) -> whether the
     *  window is full screen, and when that changes */
    titleBar?(show: unknown): Promise<unknown>
    onFullScreen?(callback: (on: boolean) => void): () => void
    /** the Stage editor's window was minimised (true) or is back (false) */
    onMinimized?(callback: (on: boolean) => void): () => void
  }
  /** a stage's commands (hotkeys, the local endpoint) -> unsubscribe */
  onCommand(callback: (cmd: CmdBody) => void): () => void
}
