// The curtain between two scenes (cut.ts), over everything on the stage but the AI label, in the editor and the output
// window alike: one canvas the stage's size that draws only while one goes by.
import { useEffect, useRef } from 'react'
import { outputOn } from './conversation'
import { onWipe, outputBy, wipesNow } from './cut'
import type { Scene } from './scene'
import { wipeTime } from './wipe'
import { paintWipe } from './wipePaint'
import { loadWipe, picture, wipePictures } from './wipePictures'

outputBy(outputOn)

export function WipeLayer({ scene: { width: w, height: h, wipe }, scale }: { scene: Scene; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // the stickers of the one a set's scenes share are there before the first of them goes by
  useEffect(() => { if (wipe) void loadWipe(wipe) }, [wipe])
  useEffect(() => {
    let frame = 0, ahead: (HTMLImageElement | null)[] = []
    const draw = () => {
      frame = 0
      const canvas = ref.current, g = canvas?.getContext('2d'), now = Date.now(), plays = wipesNow(now)
      if (!canvas || !g) return
      // gone by: nothing is held, the canvas's own pixels neither
      if (!plays.length) { ahead = []; if (canvas.width > 1) canvas.width = canvas.height = 1; return }
      const k = Math.min(2, Math.max(.25, (window.devicePixelRatio || 1) * scale)), W = Math.round(w * k), H = Math.round(h * k)
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, 0, 0)
      for (const p of plays) paintWipe(g, w, h, p.wipe, wipeTime(p, now), wipePictures)
      frame = requestAnimationFrame(draw)
    }
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw) }
    const off = onWipe((play, pictures) => {
      void loadWipe(play.wipe)
      // held until it has gone by, so what the next scene shows is read and decoded when the curtain opens
      for (const key of pictures) void picture(key).then((image) => { if (wipesNow().length) ahead.push(image) })
      kick()
    })
    kick()
    return () => { off(); cancelAnimationFrame(frame) }
  }, [w, h, scale])
  return <canvas ref={ref} className="throw-layer wipe-layer" aria-hidden="true" width={1} height={1} style={{ width: w, height: h }} />
}
