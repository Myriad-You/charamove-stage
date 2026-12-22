// The stickers of a curtain (wipePaint.ts), loaded: kept, as the same three come by again and again.
import { assetUrl } from './assets'
import type { Wipe } from './wipe'

const loaded = new Map<string, HTMLImageElement>()
/** those that are there by now, by their asset's key */
export const wipePictures: ReadonlyMap<string, HTMLImageElement> = loaded
/** a kept picture ready to be drawn; null when it can't be had */
export async function picture(key: string): Promise<HTMLImageElement | null> {
  try { const image = new Image(); image.src = await assetUrl(key); await image.decode(); return image } catch (e) { console.warn('A picture that did not load', key, e); return null }
}
/** resolves with how many of them can't be had: the curtain goes without those */
export async function loadWipe(wipe: Wipe): Promise<number> {
  const all = await Promise.all(wipe.stickers.map(async ({ key }) => {
    const image = loaded.get(key) ?? await picture(key)
    if (image) loaded.set(key, image)
    return !!image
  }))
  return all.filter((there) => !there).length
}
