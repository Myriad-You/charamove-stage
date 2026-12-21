import { useEffect, useState } from 'react'
import { actors, onActors, onFrame } from './actors'
import { imageGeometry } from './attachments'
import { copiesPictures, editorParts, onPicture } from './output/pictures'
import { store, type Item } from './scene'

/** where a character's parts are; in an output that copies the editor's characters, the editor's */
export const propSource = (id: string) => copiesPictures ? editorParts(id) : actors.get(id)?.player
const onDrawn = (f: (id: string) => void) => copiesPictures ? onPicture(f) : onFrame((actor) => f(actor.item.id))
/** Only attached images and their selection update with their source's final frame. */
export function useImageGeometry(item: Item) {
  const [, redraw] = useState(0), of = item.kind === 'image' ? item.attachment?.of : undefined
  useEffect(() => {
    if (!of) return
    const off = onDrawn((id) => { if (id === of) redraw((n) => n + 1) }), loaded = onActors(() => redraw((n) => n + 1))
    return () => { off(); loaded() }
  }, [of])
  return item.kind === 'image' ? imageGeometry(item, store.get(), propSource) : null
}
