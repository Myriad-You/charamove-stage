// The global hotkeys that work now, as a card shows them beside what they do (音效, 镜头). None in a browser.
import { useEffect, useState } from 'react'
import { desktop } from './desktopBridge'

/** a hotkey as it is written on this system's keys */
const keysOf = (accelerator: string) => /Mac/i.test(navigator.platform)
  ? accelerator.split('+').map((k) => ({ control: '⌃', ctrl: '⌃', alt: '⌥', option: '⌥', shift: '⇧', command: '⌘', cmd: '⌘' })[k.toLowerCase()] ?? ` ${k}`).join('')
  : accelerator.replace(/Control/i, 'Ctrl')

/** by command (`sound:1`, `shot:2`), as they are when the card opens */
export function useHotkeyNames() {
  const [keys, setKeys] = useState<Record<string, string>>({})
  useEffect(() => { void desktop?.hotkeys.list().then((all) => setKeys(Object.fromEntries(all.filter((k) => k.ok).map((k) => [k.do, keysOf(k.accelerator)]))), () => {}) }, [])
  return keys
}
