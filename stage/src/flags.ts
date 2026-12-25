// A/B flags: another look of something, off unless it is turned on, so the two can be compared. In this order:
//  - the address: ?flag=charamove-logo turns it on, ?flag=-charamove-logo off (several: comma-separated); kept in this browser
//  - what this browser kept
//  - the build: VITE_STAGE_FLAGS=charamove-logo, for an app with no address bar
// Nobody is put on a side by chance and nothing is reported: Stage collects no usage data.

/** charamove-logo: the import button of Charamove shows its logo (off: its name in plain text) */
export type Flag = 'charamove-logo'

const list = (value: string | null | undefined) => (value ?? '').split(',').map((s) => s.trim()).filter(Boolean)
/** what a list says of a flag: on, off (-name), or nothing; the last word counts */
const said = (value: string | null | undefined, flag: Flag) => {
  const word = list(value).findLast((s) => s === flag || s === `-${flag}`)
  return word === undefined ? null : word === flag
}
export function flagFrom(flag: Flag, from: { address?: string | null; kept?: string | null; build?: string | null }): boolean {
  return said(from.address, flag) ?? said(from.kept, flag) ?? said(from.build, flag) ?? false
}

const KEY = 'livliv-stage:flags'
function read(flag: Flag): boolean {
  const address = new URLSearchParams(globalThis.location?.search ?? '').getAll('flag').join(',')
  let kept: string | null = null
  try {
    const word = said(address, flag)
    kept = localStorage.getItem(KEY)
    if (word !== null) localStorage.setItem(KEY, kept = [...list(kept).filter((s) => s !== flag && s !== `-${flag}`), word ? flag : `-${flag}`].join(','))
  } catch { /* private mode: the address still counts */ }
  return flagFrom(flag, { address, kept, build: import.meta.env?.VITE_STAGE_FLAGS })
}

/** decided once, as the page opens */
export const flags = { charamoveLogo: read('charamove-logo') }
