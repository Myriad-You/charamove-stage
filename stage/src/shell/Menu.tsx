// A menu under its button in the top bar (TopBar.tsx, ScenesMenu.tsx). The button and the menu are in one .menu-anchor.
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ui } from './ui'

/** open: a press elsewhere closes it, and who came by the keyboard is back at its button once it goes */
export function Menu({ className = 'dropdown', children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = box.current!, anchor = menu.closest('.menu-anchor')!
    const down = (e: PointerEvent) => { if (!anchor.contains(e.target as Node)) ui.setPop(null) }
    addEventListener('pointerdown', down, true)
    return () => { removeEventListener('pointerdown', down, true); if (menu.querySelector(':focus-visible')) anchor.querySelector<HTMLElement>('button[aria-expanded]')?.focus() }
  }, [])
  return <div className={`card ${className}`} ref={box}>{children}</div>
}
