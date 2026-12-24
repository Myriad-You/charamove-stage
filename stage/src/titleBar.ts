// The desktop app's editor window has no title bar of the system's: the top bar is it (desktop/src/titleBar.ts). A page
// in a browser, and every other window, is left as it is: all of its looks hang on the class set here (styles.css).
import { desktop } from './desktopBridge'
import { store } from './scene'

/** starts it, once, before the page is drawn (main.tsx) */
export function startTitleBar() {
  const set = desktop?.titleBar ? desktop.window.titleBar : undefined
  if (!desktop || !set) return
  const page = document.documentElement.classList, full = (on: boolean) => page.toggle('full-screen', on)
  page.add('title-bar')
  // the window's buttons are the system's: they are told when the preview takes the bar away, and when a zoom makes it taller
  let was = ''
  const tell = () => {
    const show = store.mode() === 'show', now = `${show} ${devicePixelRatio}`
    if (now !== was) { was = now; void set(show).then((on) => full(on === true)) }
  }
  desktop.window.onFullScreen?.(full); store.subscribe(tell); addEventListener('resize', tell); tell()
}
