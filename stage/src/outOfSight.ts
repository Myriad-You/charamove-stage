// The desktop app's window minimised: its page goes on as if it were in sight (desktop/src/mainWindow.ts), for the output
// window, a recording, a room or a session that need the characters. With none of them on, no one sees what is drawn, so
// the characters are drawn as seldom as hidden ones (quality.ts) until the window is back or one of them comes on.
import { conversation } from './sessions/state'
import { desktop } from './desktopBridge'
import { outOfSight } from './quality'
import { outputsNow, watchOutputs } from './sessions/outputs'

/** App mounts it once */
export function watchMinimized() {
  let off = () => {}
  const back = () => { off(); off = () => {}; outOfSight(false) }
  const unlisten = desktop?.window?.onMinimized?.((minimized) => {
    back()
    if (!minimized) return
    const look = () => outOfSight(!outputsNow(conversation().running))
    off = watchOutputs(look); look()
  })
  return () => { unlisten?.(); back() }
}
