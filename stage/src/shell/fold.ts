// The top bar in a window too narrow for all its names: its buttons go by their icons one after another, only as many as
// it takes for the bar's two sides not to meet. How much that is depends on the language, the system's window buttons and
// a running recording's clock, so it is measured. (A phone's bar has its own way, shell.css.)
import { useLayoutEffect, type RefObject } from 'react'

/** in the order they give their names up, and at last the product's mark is as small as on a phone; shell.css has what
 *  each looks like then */
const ORDER = ['live', 'templates', 'rec', 'output', 'mark']

export function useFold(bar: RefObject<HTMLElement | null>, on: boolean, locale: string) {
  useLayoutEffect(() => {
    const el = bar.current!
    if (!on) { delete el.dataset.fold; return }
    const left = el.querySelector('.left')!, last = el.querySelector('.scene-switcher > button')!, right = el.querySelector('.right')!
    const fold = () => {
      for (let n = 0; n <= ORDER.length; n++) {
        el.dataset.fold = ORDER.slice(0, n).join(' ')
        if (last.getBoundingClientRect().right <= left.getBoundingClientRect().right + .5) return
      }
    }
    fold()
    // its right side changes with the language and the recording, and the mark once its picture is there; seen a frame
    // later, as folding changes them too
    let frame = 0
    const room = new ResizeObserver(fold), names = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fold) })
    room.observe(el); names.observe(right); names.observe(el.querySelector('.brand-home')!)
    return () => { cancelAnimationFrame(frame); room.disconnect(); names.disconnect() }
  }, [bar, on, locale])
}
