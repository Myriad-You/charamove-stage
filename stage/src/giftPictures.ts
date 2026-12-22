// The pictures of the gift alerts (widgets.ts), loaded once and kept: a widget is drawn in one go (widgetPaint.ts), so
// one that isn't there yet is left out, and whoever draws is told when it has come. A video has its own, all loaded
// before its first frame (paint.ts pictures).
import { assetUrl } from './assets'
import type { GiftPic } from './widgets'

const all = new Map<string, HTMLImageElement | null>(), subs = new Set<() => void>()
/** told each time one has come */
export const onGiftPicture = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
/** the picture, or undefined (and it is asked for) while it isn't there */
export function giftPicture({ asset }: GiftPic): HTMLImageElement | undefined {
  const there = all.get(asset)
  if (there !== undefined) return there ?? undefined
  all.set(asset, null)
  void assetUrl(asset).then(async (url) => { const image = new Image(); image.src = url; await image.decode(); all.set(asset, image); subs.forEach((f) => f()) })
    // asked for again when it is next drawn, but not at every frame
    .catch((error) => { console.warn('A gift picture did not load', asset, error); setTimeout(() => all.delete(asset), 10_000) })
  return undefined
}
