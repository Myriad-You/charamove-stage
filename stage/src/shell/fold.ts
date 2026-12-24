// The top bar in a window too narrow for all its names: its buttons go by their icons one after another, only as many as
// it takes for the bar's two sides not to meet. How much that is depends on the language, the system's window buttons and
// a running recording's clock, so it is measured. (A phone's bar has its own way, shell.css.)
import { useLayoutEffect, useSyncExternalStore, type RefObject } from 'react'
import { onRecording, recording } from '../recording'

/** in the order they give their names up, 镜头 and 编辑 / 预览 first; then the product's mark is as small as on a phone, and at last 录制 gives up
 *  how the video goes. shell.css has what each looks like then */
const ORDER = ['tag', 'mode', 'live', 'templates', 'rec', 'output', 'mark', 'news']

/** px of the stage's name that are kept, before the first four keep theirs */
const NAME = 80

export function useFold(bar: RefObject<HTMLElement | null>, on: boolean, locale: string) {
  // a dot is as wide in every phase, so nothing else would tell that there is room again
  const phase = useSyncExternalStore(onRecording, () => recording().phase)
  useLayoutEffect(() => {
    const el = bar.current!
    if (!on) { delete el.dataset.fold; return }
    const left = el.querySelector('.left')!, last = el.querySelector('.scene-switcher > button')!, right = el.querySelector('.right')!, name = el.querySelector<HTMLInputElement>('.name')!
    // the first four give way for the stage's name to be read, too: as much of it as NAME
    const fits = (n: number) => last.getBoundingClientRect().right <= left.getBoundingClientRect().right + .5 && (n >= 4 || name.scrollWidth <= name.clientWidth || name.offsetWidth >= NAME)
    const fold = () => {
      for (let n = 0; n <= ORDER.length; n++) {
        el.dataset.fold = ORDER.slice(0, n).join(' ')
        if (fits(n)) return
      }
    }
    fold()
    // its right side changes with the language and the recording, the mark once its picture is there, and the
    // stage's name as it is typed; seen a frame later, as folding changes them too
    let frame = 0
    const room = new ResizeObserver(fold), names = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fold) })
    room.observe(el); names.observe(right); names.observe(el.querySelector('.brand-home')!); names.observe(name)
    return () => { cancelAnimationFrame(frame); room.disconnect(); names.disconnect() }
  }, [bar, on, locale, phase])
}
