// The Stage editor draws its own title bar on macOS and Windows: its top bar reaches the window's edge and moves it, and
// the system's window buttons stand in it, so what they do stays the system's (full screen and tiling on a Mac, snap
// layouts on Windows). The page's side is stage/src/titleBar.ts. Elsewhere, and for the website's shell, the system's.
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'

export const ownTitleBar = (stage: boolean, platform: string = process.platform) => stage && (platform === 'darwin' || platform === 'win32')

/** the bar's height in the page's pixels: the editor's top bar, or the strip above a preview (styles.css says the same) */
export const BAR = { edit: 56, show: 34 }
const LIGHT = 14  // a Mac window button's height
export type Bar = { height: number; color: string; symbolColor: string; at: { x: number; y: number } }
/** `at`: 9 down is taken for the system's own place on a Mac, and the buttons put in the middle of the editor's bar
 *  instead (Electron 45): 10 then. The colour is clear, so what the page draws there (a dimmed bar behind a dialog too)
 *  is seen behind the buttons */
export function bar(show: boolean, zoom = 1): Bar {
  const height = Math.round((show ? BAR.show : BAR.edit) * zoom), y = Math.round((height - LIGHT) / 2)
  return { height, color: '#00000000', symbolColor: show ? '#e4e4e7' : '#1f1d1a', at: { x: 18, y: y === 9 ? 10 : y } }
}

export function titleBarOptions(): BrowserWindowConstructorOptions {
  const { height, color, symbolColor, at } = bar(false)
  return { titleBarStyle: 'hidden', titleBarOverlay: { height, color, symbolColor }, trafficLightPosition: at }
}
const shows = new WeakSet<BrowserWindow>()
function place(win: BrowserWindow) {
  const { height, color, symbolColor, at } = bar(shows.has(win), win.webContents.getZoomFactor())
  if (process.platform !== 'darwin') win.setTitleBarOverlay({ height, color, symbolColor })
  else if (!win.isFullScreen()) win.setWindowButtonPosition(at)  // in full screen they are the system's to place
}
/** the page went to its preview or back, or was zoomed; whether the window is full screen, where it has no buttons */
export function setTitleBar(win: BrowserWindow, show: boolean) {
  if (show) shows.add(win); else shows.delete(win)
  place(win)
  return win.isFullScreen()
}
/** full screen has no window buttons: the page takes their room back (Windows goes on saying they are there) */
export function watchFullScreen(win: BrowserWindow) {
  const tell = (on: boolean) => { if (!win.isDestroyed()) win.webContents.send('livliv:full-screen', on) }
  win.on('enter-full-screen', () => tell(true))
  win.on('leave-full-screen', () => { place(win); tell(false) })
}
