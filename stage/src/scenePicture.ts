// 存成图片: the scene being edited as a PNG its own size, drawn as a video of it is (paintScene.ts): what goes out, with no
// frames, handles or samples of the editor, see-through where the stage is. No AI label: it is for a cover, not a
// stream; the LivLiv mark as on a recording, by the plan.
import { actors } from './actors'
import { conversation } from './conversation'
import { tr } from './i18n'
import { nextPicture } from './output/pictures'
import { paintMark, pictures, spans } from './paint'
import { paintScene } from './paintScene'
import { takeLimit } from './recording'
import { characters, store } from './scene'
import { liveNow } from './widgetFeed'

export async function scenePicture(): Promise<File> {
  const scene = store.get(), { images } = await pictures([scene])
  await document.fonts.ready
  // the characters last: what they wear is placed by the same frame. One that can't show has its reason on the stage
  const cast = characters(scene).filter((c) => { const a = actors.get(c.id); return a && a.status !== 'error' })
  const stills = new Map(await Promise.all(cast.map(async (c) => [c.id, await nextPicture(c.id)] as const)))
  if ([...stills.values()].some((s) => !s)) throw new Error(tr('角色还没载入好，等一下再存'))
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, { lines, speaking } = conversation(), conv = { t: 0, lines, speaking }
  canvas.width = scene.width; canvas.height = scene.height
  // a line being said is there whole; one said before isn't
  paintScene(g, scene, { pictures: images, canvas: (id) => stills.get(id) ?? undefined, parts: (id) => actors.get(id)?.player, conv, spans: spans([conv]), t: 1e6, live: liveNow(), now: Date.now(), clear: true })
  if (takeLimit().mark) paintMark(g, scene.width, scene.height)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error(tr('这张图没有存成'))
  return new File([blob], `${(scene.name || tr('舞台')).replace(/[\\/:*?"<>|]/g, '_')}.png`, { type: 'image/png' })
}
export async function savePicture() {
  const file = await scenePicture(), a = document.createElement('a')
  a.href = URL.createObjectURL(file); a.download = file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
