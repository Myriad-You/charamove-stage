// Pictures on their way to an image model and back (PictureMaker.tsx): the cast as it stands on the stage, to be drawn
// after, and a sticker cut down to what is drawn of it.
import { inspectPicture } from './assets'
import { drawnBox } from './drawPicture'
import { nextPicture } from './output/pictures'
import { paintCharacter } from './paint'
import { characters, type Scene } from './scene'

/** who can be shown: your own characters on the stage, not a friend's from another computer */
export const shownCast = (s: Scene) => characters(s).filter((c) => !c.remote)
/** where each character stands across the stage, 0 left … 1 right (a friend's needs room too) */
export const standing = (s: Scene) => characters(s).map((c) => (c.x + c.w / 2) / s.width)

/** the cast on grey, each in its place, as a data: address; null when none could be had */
export async function castPicture(s: Scene): Promise<string | null> {
  const cast = shownCast(s), stills = await Promise.all(cast.map((c) => nextPicture(c.id))), k = 1536 / Math.max(s.width, s.height)
  if (!stills.some(Boolean)) return null
  const to = document.createElement('canvas'), g = to.getContext('2d')
  to.width = Math.round(s.width * k); to.height = Math.round(s.height * k)
  if (!g) return null
  g.fillStyle = '#808080'; g.fillRect(0, 0, to.width, to.height); g.scale(k, k)
  cast.forEach((c, i) => { const still = stills[i]; if (still) paintCharacter(g, { ...c, shadow: false }, still) })
  return to.toDataURL('image/png')
}

/** a sticker without its empty margins, so its size on the stage is its own; clear: false when it came with a background */
export async function trimmed(file: File): Promise<{ file: File; clear: boolean }> {
  await inspectPicture(file)  // one that can't be read, or is too big, is said to be
  const image = await createImageBitmap(file), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })
  try {
    if (!g) return { file, clear: true }
    c.width = image.width; c.height = image.height; g.drawImage(image, 0, 0)
    const { box, clear } = drawnBox(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
    if (!box || !clear) return { file, clear }
    c.width = box.w; c.height = box.h; g.drawImage(image, -box.x, -box.y)
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'))
    return { file: blob ? new File([blob], file.name, { type: 'image/png' }) : file, clear }
  } finally { image.close() }
}
