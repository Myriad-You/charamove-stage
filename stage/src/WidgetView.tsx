// One of the 直播素材 on the stage, in the editor and the output window alike: a canvas its own size, drawn again only
// when what it shows changes (widgetPaint.ts).
import { useEffect, useRef } from 'react'
import { tr, useLocale } from './i18n'
import { giftPicture, onGiftPicture } from './giftPictures'
import { font } from './paint'
import { giftWords, liveNow, onLive } from './widgetFeed'
import { paintWidget, stillFor, type Samples } from './widgetPaint'
import type { WidgetItem } from './widgets'

const samples = (): Samples => ({
  chat: [{ user: tr('小鱼'), text: tr('晚上好！') }, { user: tr('阿柚'), text: tr('今天唱什么歌呀') }, { user: tr('路过的猫'), text: tr('第一次来，好可爱') }],
  gift: { user: tr('小鱼'), gift: giftWords({ from: 'test', kind: 'cheer', count: 100 }), note: '' },
  slots: [{ when: tr('周三 20:00'), what: tr('杂谈') }, { when: tr('周五 20:00'), what: tr('唱歌') }, { when: tr('周日 15:00'), what: tr('打游戏') }],
  songs: [tr('第一首歌'), tr('第二首歌'), tr('第三首歌')],
})

/** room around it for what flies out of the thanks (a share of its size) */
const OVER = .12
export function WidgetView({ item, edit, scale }: { item: WidgetItem; edit: boolean; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null), locale = useLocale()
  useEffect(() => {
    let frame = 0, timer = 0
    const draw = () => {
      frame = 0; clearTimeout(timer)
      const canvas = ref.current, g = canvas?.getContext('2d')
      if (!canvas || !g) return
      const k = Math.min(2, Math.max(.25, (window.devicePixelRatio || 1) * scale)), ox = item.w * OVER, oy = item.h * OVER
      const W = Math.round((item.w + ox * 2) * k), H = Math.round((item.h + oy * 2) * k), now = Date.now()
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, ox * k, oy * k)
      paintWidget(g, item, liveNow(), now, font(), edit ? samples() : undefined, giftPicture)
      const still = stillFor(item, liveNow(), now)
      if (!still) frame = requestAnimationFrame(draw)
      else if (still < Infinity) timer = window.setTimeout(draw, Math.min(still + 5, 60_000))
    }
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw) }
    kick()
    // a gift's picture is there before the gift is
    if (item.type === 'alert') item.art?.forEach((pic) => pic && giftPicture(pic))
    void document.fonts.ready.then(kick)
    const off = onLive(kick), offPicture = onGiftPicture(kick)
    return () => { off(); offPicture(); cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [item, edit, scale, locale])
  return <canvas ref={ref} className="widget-item" width={1} height={1} aria-hidden="true" style={{ left: `${-OVER * 100}%`, top: `${-OVER * 100}%`, width: `${100 + OVER * 200}%`, height: `${100 + OVER * 200}%` }} />
}
