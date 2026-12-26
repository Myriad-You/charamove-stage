// The small round picture of a character in the bar over the stage: the one its model comes with, else its face cut out
// of the character as the stage draws it (an imported one). Until there is one, the bar shows its first letter.
import { useEffect, useReducer, useState } from 'react'
import { actors, faceOf, onActors } from '../actors'
import { nextPicture } from '../output/pictures'
import type { CharacterItem } from '../scene'

/** at least twice the size it is shown at */
const SIZE = 72
/** cut out once for each model in this window; null: it is being cut out, or gave none */
const cut = new Map<string, string | null>(), missing = new Set<string>()
/** the faces shown: told when one has been cut out, as two characters may be of one model */
const waiting = new Set<() => void>()

async function cutOut(c: CharacterItem, key: string) {
  cut.set(key, null)
  const drawn = await nextPicture(c.id)
  if (!drawn) { cut.delete(key); return }
  const face = faceOf(c), model = actors.get(c.id)?.player.model, whole = !!model && 'fullBody' in model && !!model.fullBody
  const x = (face.x - c.x) / c.w * drawn.width, y = (face.y - c.y) / c.h * drawn.height
  const side = Math.min(drawn.width, drawn.height * (whole ? .2 : .5)), to = document.createElement('canvas')
  to.width = to.height = SIZE
  to.getContext('2d')!.drawImage(drawn, x - side / 2, y - side / 2, side, side, 0, 0, SIZE, SIZE)
  cut.set(key, to.toDataURL('image/webp', .9)); waiting.forEach((tell) => tell())
}

/** close: the picture is a bust, shown closer in for the face to be seen */
export function useFace(c: CharacterItem): { src: string | null; close: boolean; failed: () => void } {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const own = c.model.type === 'url' ? c.model.url + 'avatar.webp' : null, key = c.model.type === 'url' ? c.model.url : c.model.key
  const [lost, setLost] = useState(() => !!own && missing.has(own)), needs = !own || lost
  useEffect(() => { setLost(!!own && missing.has(own)) }, [own])
  useEffect(() => {
    if (!needs || cut.get(key)) return
    const look = () => { if (cut.has(key) || c.hidden || actors.get(c.id)?.status !== 'ready') return; void cutOut(c, key).catch(() => {}) }
    // nothing is drawn while the page is out of sight, so it is tried again once it is back
    const off = onActors(look); waiting.add(again); document.addEventListener('visibilitychange', look); look()
    return () => { off(); waiting.delete(again); document.removeEventListener('visibilitychange', look) }
  }, [needs, key, c.id, c.hidden])
  return { src: needs ? cut.get(key) ?? null : own, close: !needs, failed: () => { if (own) { missing.add(own); setLost(true) } } }
}
